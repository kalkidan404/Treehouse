import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClubMemberStatus, ClubRole, ClubVisibility, ConversationType, MembershipPolicy } from '@prisma/client';

const state = vi.hoisted(() => ({
  clubs: [] as Array<Record<string, any>>,
  memberships: [] as Array<Record<string, any>>,
  conversationMembers: [] as Array<Record<string, any>>,
  lockTails: new Map<string, Promise<void>>(),
  lockEvents: [] as Array<{ table: string; id: string }>,
  nextId: 0,
  transactionCount: 0,
  messageFindMany: vi.fn(),
  messageCreate: vi.fn(),
  revoke: vi.fn(),
  join: vi.fn(),
}));

vi.mock('../src/lib/prisma.js', () => ({ prisma: {} }));
vi.mock('../src/config/env.js', () => ({ env: {} }));
vi.mock('../src/lib/storage.js', () => ({ storage: {} }));
vi.mock('../src/lib/tx.js', () => ({
  withTransaction: async (
    callback: (tx: Record<string, any>, context: Record<string, any>) => Promise<unknown>
  ) => {
    state.transactionCount += 1;
    const tx: Record<string, any> = {
      releases: [] as Array<() => void>,
      snapshot: null as Record<string, any> | null,
    };
    tx.bookClub = {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const club = state.clubs.find((item) => item.id === where.id);
        if (!club) return null;
        return {
          ...club,
          members: state.memberships.filter(
            (member) =>
              member.clubId === club.id &&
              member.role === ClubRole.OWNER &&
              member.status === ClubMemberStatus.ACTIVE &&
              member.leftAt === null
          ),
        };
      },
    };
    tx.clubMember = {
      findMany: async ({ where }: { where: Record<string, any> }) =>
        state.memberships
          .filter((member) => Object.entries(where).every(([key, value]) => member[key] === value))
          .map(({ id, userId }) => ({ id, userId })),
      findFirst: async ({ where }: { where: Record<string, any> }) =>
        state.memberships.find((member) => Object.entries(where).every(([key, value]) => member[key] === value)) ??
        null,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, any> }) => {
        const membership = state.memberships.find((member) => member.id === where.id);
        if (!membership) throw new Error('Membership not found.');
        Object.assign(membership, data);
        return membership;
      },
      create: async ({ data }: { data: Record<string, any> }) => {
        const membership = {
          id: `club-member-${++state.nextId}`,
          joinedAt: new Date(),
          leftAt: null,
          ...data,
        };
        state.memberships.push(membership);
        return membership;
      },
    };
    tx.conversationMember = {
      findUnique: async ({
        where,
      }: {
        where: { conversationId_userId: { conversationId: string; userId: string } };
      }) => {
        const key = where.conversationId_userId;
        const member = state.conversationMembers.find(
          (item) => item.conversationId === key.conversationId && item.userId === key.userId
        );
        if (!member) return null;
        return {
          ...member,
          conversation: {
            id: key.conversationId,
            type: ConversationType.CLUB,
            members: state.conversationMembers
              .filter((item) => item.conversationId === key.conversationId && item.leftAt === null)
              .map((item) => ({
                ...item,
                user: { id: item.userId, status: 'ACTIVE', username: 'reader', displayName: 'Reader' },
              })),
          },
        };
      },
      updateMany: async ({ where, data }: { where: Record<string, any>; data: Record<string, any> }) => {
        let count = 0;
        for (const member of state.conversationMembers) {
          if (Object.entries(where).every(([key, value]) => member[key] === value)) {
            Object.assign(member, data);
            count += 1;
          }
        }
        return { count };
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { conversationId_userId: { conversationId: string; userId: string } };
        create: Record<string, any>;
        update: Record<string, any>;
      }) => {
        const key = where.conversationId_userId;
        const existing = state.conversationMembers.find(
          (item) => item.conversationId === key.conversationId && item.userId === key.userId
        );
        if (existing) Object.assign(existing, update);
        else state.conversationMembers.push({ ...create, leftAt: null });
      },
    };
    tx.message = {
      findMany: state.messageFindMany,
      create: state.messageCreate,
    };
    tx.block = { findFirst: async () => null };

    const hooks: Array<() => void | Promise<void>> = [];
    try {
      const result = await callback(tx, { afterCommit: (hook: () => void | Promise<void>) => hooks.push(hook) });
      for (const hook of hooks) await hook();
      return result;
    } catch (error) {
      if (tx.snapshot) {
        state.clubs = tx.snapshot.clubs;
        state.memberships = tx.snapshot.memberships;
        state.conversationMembers = tx.snapshot.conversationMembers;
        state.nextId = tx.snapshot.nextId;
      }
      throw error;
    } finally {
      for (const release of tx.releases.reverse()) release();
    }
  },
  lockRow: async (tx: Record<string, any>, table: string, id: string) => {
    state.lockEvents.push({ table, id });
    const key = `${table}:${id}`;
    const previous = state.lockTails.get(key) ?? Promise.resolve();
    let unlock = () => undefined;
    const current = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    const tail = previous.then(() => current);
    state.lockTails.set(key, tail);
    await previous;
    if (table === 'BookClub' && !tx.snapshot) {
      tx.snapshot = structuredClone({
        clubs: state.clubs,
        memberships: state.memberships,
        conversationMembers: state.conversationMembers,
        nextId: state.nextId,
      });
    }
    tx.releases.push(() => {
      unlock();
      if (state.lockTails.get(key) === tail) state.lockTails.delete(key);
    });
  },
}));
vi.mock('../src/services/notification.service.js', () => ({ notify: vi.fn() }));
vi.mock('../src/realtime/rooms.js', () => ({
  joinUserToConversation: state.join,
  revokeUserFromConversation: state.revoke,
}));
vi.mock('../src/realtime/emit.js', () => ({ emitNewMessage: vi.fn() }));

import { joinOpenClub, leaveClub, removeMember, transferOwnership } from '../src/services/clubMembership.service.js';
import { listConversationMessages, sendMessage } from '../src/services/conversation.service.js';

const clubId = '00000000-0000-4000-8000-000000000001';
const ownerId = '00000000-0000-4000-8000-000000000002';
const memberId = '00000000-0000-4000-8000-000000000003';
const secondMemberId = '00000000-0000-4000-8000-000000000004';
const conversationId = '00000000-0000-4000-8000-000000000005';

function seed() {
  state.clubs = [
    {
      id: clubId,
      visibility: ClubVisibility.PUBLIC,
      membershipPolicy: MembershipPolicy.OPEN,
      conversation: { id: conversationId },
    },
  ];
  state.memberships = [
    {
      id: 'membership-owner',
      clubId,
      userId: ownerId,
      role: ClubRole.OWNER,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
      joinedAt: new Date('2025-01-01T00:00:00.000Z'),
    },
    {
      id: 'membership-member',
      clubId,
      userId: memberId,
      role: ClubRole.MEMBER,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
      joinedAt: new Date('2025-02-01T00:00:00.000Z'),
    },
    {
      id: 'membership-second',
      clubId,
      userId: secondMemberId,
      role: ClubRole.MEMBER,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
      joinedAt: new Date('2025-03-01T00:00:00.000Z'),
    },
  ];
  state.conversationMembers = [ownerId, memberId, secondMemberId].map((userId) => ({
    conversationId,
    userId,
    leftAt: null,
  }));
  state.lockTails.clear();
  state.lockEvents = [];
  state.nextId = 0;
  state.transactionCount = 0;
  state.messageFindMany.mockReset().mockResolvedValue([]);
  state.messageCreate.mockReset();
  state.revoke.mockReset();
  state.join.mockReset();
}

function activeOwners() {
  return state.memberships.filter(
    (member) =>
      member.clubId === clubId &&
      member.role === ClubRole.OWNER &&
      member.status === ClubMemberStatus.ACTIVE &&
      member.leftAt === null
  );
}

describe('club membership management', () => {
  beforeEach(() => seed());

  it('leaves and rejoins without overwriting membership history', async () => {
    const priorMembership = state.memberships.find((member) => member.userId === memberId);

    await leaveClub(clubId, memberId);

    expect(priorMembership).toMatchObject({ status: ClubMemberStatus.LEFT });
    expect(priorMembership?.leftAt).toBeInstanceOf(Date);
    expect(state.conversationMembers.find((member) => member.userId === memberId)?.leftAt).toBeInstanceOf(Date);
    expect(state.revoke).toHaveBeenCalledWith(memberId, conversationId);
    expect(activeOwners()).toHaveLength(1);

    await joinOpenClub(clubId, memberId);

    expect(state.memberships).toHaveLength(4);
    expect(priorMembership?.status).toBe(ClubMemberStatus.LEFT);
    expect(state.memberships[3]).toMatchObject({
      clubId,
      userId: memberId,
      role: ClubRole.MEMBER,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
    });
    expect(state.conversationMembers.find((member) => member.userId === memberId)?.leftAt).toBeNull();
    expect(state.join).toHaveBeenCalledWith(memberId, conversationId);
  });

  it('prevents the owner from leaving', async () => {
    await expect(leaveClub(clubId, ownerId)).rejects.toMatchObject({
      statusCode: 409,
      code: 'OWNER_MUST_TRANSFER',
    });
    expect(activeOwners()).toHaveLength(1);
    expect(state.memberships.find((member) => member.userId === ownerId)?.leftAt).toBeNull();
  });

  it('only lets the owner remove another active member and synchronizes conversation access', async () => {
    await expect(removeMember(memberId, clubId, secondMemberId)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    await expect(removeMember(ownerId, clubId, ownerId)).rejects.toMatchObject({ code: 'SELF_REMOVE' });

    await removeMember(ownerId, clubId, memberId);

    expect(state.memberships.find((member) => member.userId === memberId)).toMatchObject({
      status: ClubMemberStatus.REMOVED,
    });
    expect(state.memberships.find((member) => member.userId === memberId)?.leftAt).toBeInstanceOf(Date);
    expect(state.conversationMembers.find((member) => member.userId === memberId)?.leftAt).toBeInstanceOf(Date);
    expect(state.revoke).toHaveBeenCalledWith(memberId, conversationId);
    expect(activeOwners()).toHaveLength(1);
  });

  it('rolls back a club departure when active conversation membership is missing', async () => {
    state.conversationMembers.find((member) => member.userId === memberId)!.leftAt = new Date();

    await expect(leaveClub(clubId, memberId)).rejects.toMatchObject({
      statusCode: 409,
      code: 'MEMBERSHIP_SYNC_FAILED',
    });

    expect(state.memberships.find((member) => member.userId === memberId)?.status).toBe(ClubMemberStatus.ACTIVE);
    expect(state.revoke).not.toHaveBeenCalled();
  });

  it('transfers ownership atomically to an active member without changing conversation access', async () => {
    await transferOwnership(ownerId, clubId, memberId);

    expect(state.memberships.find((member) => member.userId === ownerId)?.role).toBe(ClubRole.MEMBER);
    expect(state.memberships.find((member) => member.userId === memberId)?.role).toBe(ClubRole.OWNER);
    expect(activeOwners()).toHaveLength(1);
    expect(state.conversationMembers.every((member) => member.leftAt === null)).toBe(true);
    expect(state.revoke).not.toHaveBeenCalled();
  });

  it('rejects invalid ownership transfers and refuses a club with broken owner state', async () => {
    await expect(transferOwnership(memberId, clubId, secondMemberId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(transferOwnership(ownerId, clubId, ownerId)).rejects.toMatchObject({ code: 'SELF_TRANSFER' });
    await expect(transferOwnership(ownerId, clubId, '00000000-0000-4000-8000-000000000006')).rejects.toMatchObject({
      code: 'TARGET_NOT_MEMBER',
    });

    state.memberships.push({
      id: 'duplicate-owner',
      clubId,
      userId: secondMemberId,
      role: ClubRole.OWNER,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
    });
    await expect(transferOwnership(ownerId, clubId, memberId)).rejects.toMatchObject({
      statusCode: 409,
      code: 'OWNER_INTEGRITY',
    });
    expect(activeOwners()).toHaveLength(2);
  });

  it('refuses membership changes if the club has no active owner', async () => {
    state.memberships.find((member) => member.userId === ownerId)!.status = ClubMemberStatus.LEFT;
    state.memberships.find((member) => member.userId === ownerId)!.leftAt = new Date();

    await expect(leaveClub(clubId, memberId)).rejects.toMatchObject({ code: 'OWNER_INTEGRITY' });
    await expect(removeMember(ownerId, clubId, memberId)).rejects.toMatchObject({ code: 'OWNER_INTEGRITY' });
    await expect(transferOwnership(ownerId, clubId, memberId)).rejects.toMatchObject({ code: 'OWNER_INTEGRITY' });
    expect(state.memberships.find((member) => member.userId === memberId)?.status).toBe(ClubMemberStatus.ACTIVE);
  });

  it('serializes competing membership changes and preserves a single active owner', async () => {
    const outcomes = await Promise.allSettled([
      removeMember(ownerId, clubId, memberId),
      transferOwnership(ownerId, clubId, memberId),
    ]);

    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(activeOwners()).toHaveLength(1);

    const target = state.memberships.find((member) => member.userId === memberId);
    const conversationMember = state.conversationMembers.find((member) => member.userId === memberId);
    if (target?.role === ClubRole.OWNER) {
      expect(target.status).toBe(ClubMemberStatus.ACTIVE);
      expect(conversationMember?.leftAt).toBeNull();
    } else {
      expect(target?.status).toBe(ClubMemberStatus.REMOVED);
      expect(conversationMember?.leftAt).toBeInstanceOf(Date);
    }
  });

  it('serializes a member leaving against owner removal of that same member', async () => {
    const outcomes = await Promise.allSettled([
      leaveClub(clubId, memberId),
      removeMember(ownerId, clubId, memberId),
    ]);

    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(activeOwners()).toHaveLength(1);
    expect([ClubMemberStatus.LEFT, ClubMemberStatus.REMOVED]).toContain(
      state.memberships.find((member) => member.userId === memberId)?.status
    );
    expect(state.conversationMembers.find((member) => member.userId === memberId)?.leftAt).toBeInstanceOf(Date);
  });

  it('serializes concurrent transfers so only the first current-owner transfer succeeds', async () => {
    const outcomes = await Promise.allSettled([
      transferOwnership(ownerId, clubId, memberId),
      transferOwnership(ownerId, clubId, secondMemberId),
    ]);

    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(activeOwners()).toHaveLength(1);
    expect(state.lockEvents.filter((event) => event.table === 'BookClub')).toHaveLength(2);
  });

  it('serializes owner departure against ownership transfer without leaving the club ownerless', async () => {
    const outcomes = await Promise.allSettled([
      leaveClub(clubId, ownerId),
      transferOwnership(ownerId, clubId, memberId),
    ]);

    expect(outcomes.filter((result) => result.status === 'fulfilled').length).toBeGreaterThanOrEqual(1);
    expect(activeOwners()).toHaveLength(1);
    expect(activeOwners()[0]?.userId).toBe(memberId);

    const formerOwner = state.memberships.find((member) => member.userId === ownerId);
    const ownerConversationMember = state.conversationMembers.find((member) => member.userId === ownerId);
    if (formerOwner?.status === ClubMemberStatus.LEFT) {
      expect(ownerConversationMember?.leftAt).toBeInstanceOf(Date);
    } else {
      expect(formerOwner?.role).toBe(ClubRole.MEMBER);
      expect(ownerConversationMember?.leftAt).toBeNull();
    }
  });

  it('denies former members message history and sending after leaving', async () => {
    await leaveClub(clubId, memberId);

    await expect(listConversationMessages(conversationId, memberId)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    await expect(sendMessage(conversationId, memberId, 'hello')).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    expect(state.messageFindMany).not.toHaveBeenCalled();
    expect(state.messageCreate).not.toHaveBeenCalled();
  });

  it('denies removed members message history and sending', async () => {
    await removeMember(ownerId, clubId, memberId);

    await expect(listConversationMessages(conversationId, memberId)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    await expect(sendMessage(conversationId, memberId, 'hello')).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    expect(state.messageFindMany).not.toHaveBeenCalled();
    expect(state.messageCreate).not.toHaveBeenCalled();
  });
});
