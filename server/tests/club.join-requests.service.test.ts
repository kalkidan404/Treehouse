import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ClubMemberStatus,
  ClubRole,
  ClubVisibility,
  JoinRequestStatus,
  MembershipPolicy,
  NotificationType,
} from '@prisma/client';

const state = vi.hoisted(() => ({
  clubs: [] as Array<Record<string, any>>,
  memberships: [] as Array<Record<string, any>>,
  requests: [] as Array<Record<string, any>>,
  conversationMembers: [] as Array<Record<string, any>>,
  lockTails: new Map<string, Promise<void>>(),
  nextId: 0,
  notify: vi.fn(),
}));

vi.mock('../src/lib/prisma.js', () => ({ prisma: {} }));
vi.mock('../src/config/env.js', () => ({ env: {} }));
vi.mock('../src/lib/tx.js', () => ({
  withTransaction: async (
    callback: (tx: Record<string, any>, context: Record<string, any>) => Promise<unknown>
  ) => {
    const tx: Record<string, any> = { releases: [] as Array<() => void> };
    tx.bookClub = {
      findUnique: async ({
        where,
        include,
      }: {
        where: { id: string };
        include?: { members?: { where?: Record<string, any> } };
      }) => {
        const club = state.clubs.find((item) => item.id === where.id);
        if (!club) return null;
        const ownerMembership = club.ownerId
          ? {
              userId: club.ownerId,
              role: ClubRole.OWNER,
              status: ClubMemberStatus.ACTIVE,
              leftAt: null,
            }
          : null;
        return {
          ...club,
          members:
            ownerMembership &&
            Object.entries(include?.members?.where ?? {}).every(([key, value]) => ownerMembership[key] === value)
              ? [ownerMembership]
              : [],
          conversation: club.conversationId ? { id: club.conversationId } : null,
        };
      },
    };
    tx.clubMember = {
      findFirst: async ({ where }: { where: Record<string, any> }) =>
        state.memberships.find((item) => Object.entries(where).every(([key, value]) => item[key] === value)) ??
        null,
      create: async ({ data }: { data: Record<string, any> }) => {
        const member = {
          id: `membership-${++state.nextId}`,
          status: ClubMemberStatus.ACTIVE,
          leftAt: null,
          ...data,
        };
        state.memberships.push(member);
        return member;
      },
    };
    tx.clubJoinRequest = {
      findFirst: async ({ where }: { where: Record<string, any> }) =>
        state.requests.find((item) => Object.entries(where).every(([key, value]) => item[key] === value)) ?? null,
      findUnique: async ({
        where,
        include,
      }: {
        where: { id: string };
        include?: { club?: { include?: { members?: { where?: Record<string, any> } } } };
      }) => {
        const req = state.requests.find((item) => item.id === where.id);
        if (!req) return null;
        const club = state.clubs.find((item) => item.id === req.clubId);
        const ownerMembership = club?.ownerId
          ? {
              userId: club.ownerId,
              role: ClubRole.OWNER,
              status: ClubMemberStatus.ACTIVE,
              leftAt: null,
            }
          : null;
        return {
          ...req,
          club: club
            ? {
                ...club,
                members:
                  ownerMembership &&
                  Object.entries(include?.club?.include?.members?.where ?? {}).every(
                    ([key, value]) => ownerMembership[key] === value
                  )
                    ? [ownerMembership]
                    : [],
                conversation: club.conversationId ? { id: club.conversationId } : null,
              }
            : null,
        };
      },
      create: async ({ data }: { data: Record<string, any> }) => {
        const club = state.clubs.find((item) => item.id === data.clubId);
        const req = {
          id: `request-${++state.nextId}`,
          createdAt: new Date(),
          ...data,
          club: { name: club?.name ?? 'Reading Circle' },
          requester: {
            id: data.requesterId,
            username: 'reader',
            displayName: 'Reader',
            avatarPath: null,
          },
        };
        state.requests.push(req);
        return req;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, any> }) => {
        const req = state.requests.find((item) => item.id === where.id);
        if (!req) throw new Error('Join request not found.');
        Object.assign(req, data);
        return req;
      },
    };
    tx.conversationMember = {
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
    tx.block = { findFirst: async () => null };

    const hooks: Array<() => void | Promise<void>> = [];
    try {
      const result = await callback(tx, { afterCommit: (hook: () => void | Promise<void>) => hooks.push(hook) });
      for (const hook of hooks) await hook();
      return result;
    } finally {
      for (const release of tx.releases.reverse()) release();
    }
  },
  lockRow: async (tx: Record<string, any>, table: string, id: string) => {
    const key = `${table}:${id}`;
    const previous = state.lockTails.get(key) ?? Promise.resolve();
    let unlock = () => undefined;
    const current = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    const tail = previous.then(() => current);
    state.lockTails.set(key, tail);
    await previous;
    tx.releases.push(() => {
      unlock();
      if (state.lockTails.get(key) === tail) state.lockTails.delete(key);
    });
  },
}));
vi.mock('../src/services/notification.service.js', () => ({ notify: state.notify }));
vi.mock('../src/realtime/rooms.js', () => ({
  joinUserToConversation: vi.fn(),
  revokeUserFromConversation: vi.fn(),
}));

import { joinOpenClub } from '../src/services/clubMembership.service.js';
import {
  approveJoinRequest,
  cancelJoinRequest,
  createJoinRequest,
  rejectJoinRequest,
} from '../src/services/clubJoinRequest.service.js';

const clubId = '00000000-0000-4000-8000-000000000001';
const ownerId = '00000000-0000-4000-8000-000000000002';
const requesterId = '00000000-0000-4000-8000-000000000003';
const otherUserId = '00000000-0000-4000-8000-000000000004';
const conversationId = '00000000-0000-4000-8000-000000000005';

function seedClub(
  visibility = ClubVisibility.PUBLIC,
  membershipPolicy: MembershipPolicy | null = MembershipPolicy.APPROVAL_REQUIRED
) {
  state.clubs = [{ id: clubId, name: 'Reading Circle', visibility, membershipPolicy, ownerId, conversationId }];
  state.memberships = [
    {
      id: 'owner-membership',
      clubId,
      userId: ownerId,
      role: ClubRole.OWNER,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
    },
  ];
  state.requests = [];
  state.conversationMembers = [{ conversationId, userId: ownerId, leftAt: null }];
  state.nextId = 0;
  state.lockTails.clear();
  state.notify.mockReset();
}

function seedRequest(id: string, requester = requesterId) {
  state.requests.push({
    id,
    clubId,
    requesterId: requester,
    status: JoinRequestStatus.PENDING,
    createdAt: new Date(),
    respondedAt: null,
  });
}

describe('club joining and join request lifecycle', () => {
  beforeEach(() => seedClub());

  it('allows direct joining only for a public OPEN club', async () => {
    state.clubs[0]!.membershipPolicy = MembershipPolicy.OPEN;

    await joinOpenClub(clubId, requesterId);

    expect(state.memberships).toContainEqual(
      expect.objectContaining({
        clubId,
        userId: requesterId,
        role: ClubRole.MEMBER,
        status: ClubMemberStatus.ACTIVE,
      })
    );
    expect(state.conversationMembers).toContainEqual(
      expect.objectContaining({ conversationId, userId: requesterId, leftAt: null })
    );

    state.clubs[0]!.membershipPolicy = MembershipPolicy.APPROVAL_REQUIRED;
    await expect(joinOpenClub(clubId, otherUserId)).rejects.toMatchObject({ code: 'POLICY_MISMATCH' });
  });

  it('refuses direct joining and join requests for private clubs', async () => {
    state.clubs[0]!.visibility = ClubVisibility.PRIVATE;

    await expect(joinOpenClub(clubId, requesterId)).rejects.toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
    await expect(createJoinRequest(clubId, requesterId)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });

    expect(state.requests).toHaveLength(0);
    expect(state.memberships).toHaveLength(1);
    expect(state.notify).not.toHaveBeenCalled();
  });

  it('creates a pending request for a public approval-required club', async () => {
    const result = await createJoinRequest(clubId, requesterId);

    expect(result).toMatchObject({
      clubId,
      status: JoinRequestStatus.PENDING,
      requester: { id: requesterId },
    });
    expect(state.requests).toHaveLength(1);
    expect(state.memberships).toHaveLength(1);
    expect(state.notify).toHaveBeenCalledTimes(1);
    expect(state.notify).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        recipientId: ownerId,
        actorId: requesterId,
        type: NotificationType.CLUB_JOIN_REQUEST_RECEIVED,
        clubId,
        clubJoinRequestId: state.requests[0]?.id,
      })
    );
  });

  it('does not allow a request for a public OPEN club', async () => {
    state.clubs[0]!.membershipPolicy = MembershipPolicy.OPEN;

    await expect(createJoinRequest(clubId, requesterId)).rejects.toMatchObject({ code: 'POLICY_MISMATCH' });
    expect(state.requests).toHaveLength(0);
    expect(state.notify).not.toHaveBeenCalled();
  });

  it('prevents duplicate pending requests both sequentially and concurrently', async () => {
    await createJoinRequest(clubId, requesterId);
    await expect(createJoinRequest(clubId, requesterId)).rejects.toMatchObject({ code: 'DUPLICATE_PENDING' });

    seedClub();
    const outcomes = await Promise.allSettled([
      createJoinRequest(clubId, requesterId),
      createJoinRequest(clubId, requesterId),
    ]);

    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(state.requests).toHaveLength(1);
    expect(state.notify).toHaveBeenCalledTimes(1);
    expect(state.notify).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        recipientId: ownerId,
        actorId: requesterId,
        type: NotificationType.CLUB_JOIN_REQUEST_RECEIVED,
      })
    );
  });

  it('allows requesters to cancel their own pending request only', async () => {
    seedRequest('request-cancel');

    await expect(cancelJoinRequest('request-cancel', otherUserId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await cancelJoinRequest('request-cancel', requesterId);

    expect(state.requests[0]?.status).toBe(JoinRequestStatus.CANCELLED);
    await expect(cancelJoinRequest('request-cancel', requesterId)).rejects.toMatchObject({ code: 'NOT_PENDING' });
    expect(state.notify).not.toHaveBeenCalled();
  });

  it('approves a pending request with active club and conversation membership', async () => {
    seedRequest('request-approve');

    await expect(approveJoinRequest('request-approve', ownerId)).resolves.toEqual({ clubId, conversationId });

    expect(state.requests[0]?.status).toBe(JoinRequestStatus.APPROVED);
    expect(state.memberships).toContainEqual(
      expect.objectContaining({
        clubId,
        userId: requesterId,
        role: ClubRole.MEMBER,
        status: ClubMemberStatus.ACTIVE,
        leftAt: null,
      })
    );
    expect(state.conversationMembers.filter((item) => item.userId === requesterId)).toHaveLength(1);
    expect(state.notify).toHaveBeenCalledTimes(1);
    expect(state.notify).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        recipientId: requesterId,
        actorId: ownerId,
        type: NotificationType.CLUB_JOIN_REQUEST_APPROVED,
        clubId,
        clubJoinRequestId: 'request-approve',
      })
    );
  });

  it('rejects a pending request without creating either membership', async () => {
    seedRequest('request-reject');

    await rejectJoinRequest('request-reject', ownerId);

    expect(state.requests[0]?.status).toBe(JoinRequestStatus.REJECTED);
    expect(state.memberships).toHaveLength(1);
    expect(state.conversationMembers).toHaveLength(1);
    expect(state.notify).toHaveBeenCalledTimes(1);
    expect(state.notify).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        recipientId: requesterId,
        actorId: ownerId,
        type: NotificationType.CLUB_JOIN_REQUEST_REJECTED,
        clubId,
        clubJoinRequestId: 'request-reject',
      })
    );
  });

  it('serializes concurrent approvals so a requester gets only one active membership', async () => {
    seedRequest('request-first');
    seedRequest('request-second');

    const outcomes = await Promise.allSettled([
      approveJoinRequest('request-first', ownerId),
      approveJoinRequest('request-second', ownerId),
    ]);

    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(state.memberships.filter((item) => item.userId === requesterId && item.leftAt === null)).toHaveLength(1);
    expect(state.conversationMembers.filter((item) => item.userId === requesterId && item.leftAt === null)).toHaveLength(1);
    expect(state.notify).toHaveBeenCalledTimes(1);
    expect(state.notify).toHaveBeenCalledTimes(1);
  });

  it('denies approval and rejection by non-owners', async () => {
    seedRequest('request-non-owner');

    await expect(approveJoinRequest('request-non-owner', otherUserId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(rejectJoinRequest('request-non-owner', otherUserId)).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(state.requests[0]?.status).toBe(JoinRequestStatus.PENDING);
    expect(state.memberships).toHaveLength(1);
    expect(state.notify).not.toHaveBeenCalled();
  });
});
