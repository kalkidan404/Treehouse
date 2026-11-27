import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ClubMemberStatus,
  ClubRole,
  ClubVisibility,
  InvitationStatus,
  NotificationType,
} from '@prisma/client';

const state = vi.hoisted(() => ({
  clubs: [] as Array<Record<string, any>>,
  users: [] as Array<Record<string, any>>,
  memberships: [] as Array<Record<string, any>>,
  invitations: [] as Array<Record<string, any>>,
  conversationMembers: [] as Array<Record<string, any>>,
  blocked: false,
  lockTails: new Map<string, Promise<void>>(),
  nextId: 0,
  transactionCount: 0,
  notify: vi.fn(),
}));

vi.mock('../src/lib/prisma.js', () => ({ prisma: {} }));
vi.mock('../src/config/env.js', () => ({ env: {} }));
vi.mock('../src/lib/storage.js', () => ({ storage: {} }));
vi.mock('../src/lib/tx.js', () => ({
  withTransaction: async (
    callback: (tx: Record<string, any>, context: Record<string, any>) => Promise<unknown>
  ) => {
    state.transactionCount += 1;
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
        return {
          ...club,
          members: state.memberships.filter(
            (member) =>
              member.clubId === club.id &&
              Object.entries(include?.members?.where ?? {}).every(([key, value]) => member[key] === value)
          ),
        };
      },
    };
    tx.user = {
      findUnique: async ({ where }: { where: { id: string } }) =>
        state.users.find((user) => user.id === where.id) ?? null,
    };
    tx.block = {
      findFirst: async () => (state.blocked ? { blockerId: 'blocked' } : null),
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
    tx.clubInvitation = {
      findMany: async ({ where }: { where: Record<string, any> }) =>
        state.invitations
          .filter((item) => Object.entries(where).every(([key, value]) => item[key] === value))
          .map(({ id, expiresAt }) => ({ id, expiresAt })),
      findUnique: async ({
        where,
        include,
      }: {
        where: { id: string };
        include?: { club?: { include?: { members?: { where?: Record<string, any> } } } };
      }) => {
        const invitation = state.invitations.find((item) => item.id === where.id);
        if (!invitation) return null;
        const club = state.clubs.find((item) => item.id === invitation.clubId);
        return {
          ...invitation,
          club: club
            ? {
                ...club,
                conversation: club.conversationId ? { id: club.conversationId } : null,
                members: state.memberships.filter((member) => {
                  const memberWhere = include?.club?.include?.members?.where ?? {};
                  return member.clubId === club.id &&
                    Object.entries(memberWhere).every(([key, value]) => member[key] === value);
                }),
              }
            : null,
        };
      },
      create: async ({ data }: { data: Record<string, any> }) => {
        const club = state.clubs.find((item) => item.id === data.clubId);
        const inviter = state.users.find((user) => user.id === data.inviterId);
        const invitee = state.users.find((user) => user.id === data.inviteeId);
        const invitation = {
          id: `invitation-${++state.nextId}`,
          createdAt: new Date(),
          ...data,
          club: {
            id: club?.id,
            name: club?.name,
            description: club?.description,
            coverPath: null,
          },
          inviter: {
            id: inviter?.id,
            username: inviter?.username,
            displayName: inviter?.displayName,
          },
          invitee: {
            id: invitee?.id,
            username: invitee?.username,
            displayName: invitee?.displayName,
            avatarPath: null,
          },
        };
        state.invitations.push(invitation);
        return invitation;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, any> }) => {
        const invitation = state.invitations.find((item) => item.id === where.id);
        if (!invitation) throw new Error('Invitation not found.');
        Object.assign(invitation, data);
        return invitation;
      },
      updateMany: async ({ where, data }: { where: Record<string, any>; data: Record<string, any> }) => {
        let count = 0;
        for (const invitation of state.invitations) {
          const matches = Object.entries(where).every(([key, value]) => {
            if (key === 'id' && typeof value === 'object' && value !== null && 'in' in value) {
              return value.in.includes(invitation.id);
            }
            return invitation[key] === value;
          });
          if (matches) {
            Object.assign(invitation, data);
            count += 1;
          }
        }
        return { count };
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

import {
  acceptClubInvitation,
  cancelClubInvitation,
  declineClubInvitation,
  inviteUserToClub,
} from '../src/services/clubInvitation.service.js';

const clubId = '00000000-0000-4000-8000-000000000001';
const ownerId = '00000000-0000-4000-8000-000000000002';
const inviteeId = '00000000-0000-4000-8000-000000000003';
const otherUserId = '00000000-0000-4000-8000-000000000004';
const conversationId = '00000000-0000-4000-8000-000000000005';

function seed(visibility = ClubVisibility.PUBLIC) {
  state.clubs = [
    { id: clubId, name: 'Reading Circle', description: 'Readers together.', visibility, conversationId },
  ];
  state.users = [
    { id: ownerId, status: 'ACTIVE', username: 'owner', displayName: 'Owner' },
    { id: inviteeId, status: 'ACTIVE', username: 'invitee', displayName: 'Invitee' },
    { id: otherUserId, status: 'ACTIVE', username: 'other', displayName: 'Other' },
  ];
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
  state.invitations = [];
  state.conversationMembers = [{ conversationId, userId: ownerId, leftAt: null }];
  state.blocked = false;
  state.lockTails.clear();
  state.nextId = 0;
  state.transactionCount = 0;
  state.notify.mockReset();
}

function seedInvitation(
  id: string,
  overrides: Record<string, any> = {}
) {
  state.invitations.push({
    id,
    clubId,
    inviterId: ownerId,
    inviteeId,
    status: InvitationStatus.PENDING,
    expiresAt: new Date(Date.now() + 60_000),
    createdAt: new Date(),
    respondedAt: null,
    ...overrides,
  });
}

describe('club invitation lifecycle', () => {
  beforeEach(() => seed());

  it.each([ClubVisibility.PUBLIC, ClubVisibility.PRIVATE])(
    'allows the owner to invite a specific user to a %s club and expires it after 30 days',
    async (visibility) => {
      seed(visibility);
      const before = Date.now();

      const result = await inviteUserToClub(ownerId, clubId, inviteeId);

      expect(result).toMatchObject({
        club: { id: clubId, name: 'Reading Circle' },
        invitee: { id: inviteeId },
        status: InvitationStatus.PENDING,
      });
      expect(new Date(result.expiresAt).getTime() - before).toBeGreaterThan(30 * 24 * 60 * 60 * 1000 - 1000);
      expect(new Date(result.expiresAt).getTime() - before).toBeLessThan(30 * 24 * 60 * 60 * 1000 + 1000);
      expect(state.notify).toHaveBeenCalledTimes(1);
      expect(state.notify).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.objectContaining({
          recipientId: inviteeId,
          actorId: ownerId,
          type: NotificationType.CLUB_INVITATION_RECEIVED,
          clubId,
          clubInvitationId: result.id,
        })
      );
    }
  );

  it('rejects non-owners, unknown/inactive invitees, blocked users, and active members', async () => {
    await expect(inviteUserToClub(otherUserId, clubId, inviteeId)).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await expect(
      inviteUserToClub(ownerId, clubId, '00000000-0000-4000-8000-000000000006')
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    state.users.find((user) => user.id === inviteeId)!.status = 'SUSPENDED';
    await expect(inviteUserToClub(ownerId, clubId, inviteeId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    state.users.find((user) => user.id === inviteeId)!.status = 'ACTIVE';

    state.blocked = true;
    await expect(inviteUserToClub(ownerId, clubId, inviteeId)).rejects.toMatchObject({ code: 'BLOCKED' });
    state.blocked = false;
    state.memberships.push({
      id: 'invitee-membership',
      clubId,
      userId: inviteeId,
      role: ClubRole.MEMBER,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
    });

    await expect(inviteUserToClub(ownerId, clubId, inviteeId)).rejects.toMatchObject({ code: 'ALREADY_MEMBER' });
    expect(state.notify).not.toHaveBeenCalled();
  });

  it('rejects duplicate invitations and serializes concurrent duplicate creation', async () => {
    await inviteUserToClub(ownerId, clubId, inviteeId);
    await expect(inviteUserToClub(ownerId, clubId, inviteeId)).rejects.toMatchObject({
      code: 'DUPLICATE_PENDING',
    });

    seed();
    const results = await Promise.allSettled([
      inviteUserToClub(ownerId, clubId, inviteeId),
      inviteUserToClub(ownerId, clubId, inviteeId),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(state.invitations).toHaveLength(1);
  });

  it('expires stale pending invitations before allowing a replacement', async () => {
    seedInvitation('expired-old', { expiresAt: new Date(Date.now() - 1) });

    await inviteUserToClub(ownerId, clubId, inviteeId);

    expect(state.invitations[0]?.status).toBe(InvitationStatus.EXPIRED);
    expect(state.invitations[1]?.status).toBe(InvitationStatus.PENDING);
  });

  it('accepts an invite atomically with active club and conversation membership', async () => {
    seedInvitation('invitation-accept');

    await expect(acceptClubInvitation('invitation-accept', inviteeId)).resolves.toEqual({
      clubId,
      conversationId,
    });

    expect(state.invitations[0]?.status).toBe(InvitationStatus.ACCEPTED);
    expect(state.memberships.filter((member) => member.userId === inviteeId && member.leftAt === null)).toHaveLength(
      1
    );
    expect(state.conversationMembers.filter((member) => member.userId === inviteeId && member.leftAt === null)).toHaveLength(
      1
    );
    expect(state.transactionCount).toBe(1);
    expect(state.notify).toHaveBeenCalledTimes(1);
    expect(state.notify).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        recipientId: ownerId,
        actorId: inviteeId,
        type: NotificationType.CLUB_INVITATION_ACCEPTED,
        clubId,
        clubInvitationId: 'invitation-accept',
      })
    );
  });

  it('requires explicit acceptance for a pending private-club invitation after the club becomes public', async () => {
    seed(ClubVisibility.PRIVATE);
    seedInvitation('invitation-after-publication');
    state.clubs[0]!.visibility = ClubVisibility.PUBLIC;

    expect(state.invitations[0]?.status).toBe(InvitationStatus.PENDING);
    expect(state.memberships.filter((member) => member.userId === inviteeId && member.leftAt === null)).toHaveLength(
      0
    );

    await expect(
      acceptClubInvitation('invitation-after-publication', inviteeId)
    ).resolves.toEqual({ clubId, conversationId });

    expect(state.invitations[0]?.status).toBe(InvitationStatus.ACCEPTED);
    expect(state.memberships.filter((member) => member.userId === inviteeId && member.leftAt === null)).toHaveLength(
      1
    );
  });

  it('does not create another active membership when the invitee is already a member', async () => {
    seedInvitation('invitation-member');
    state.memberships.push({
      id: 'existing-member',
      clubId,
      userId: inviteeId,
      role: ClubRole.MEMBER,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
    });

    await expect(acceptClubInvitation('invitation-member', inviteeId)).rejects.toMatchObject({
      code: 'ALREADY_MEMBER',
    });
    expect(state.notify).not.toHaveBeenCalled();
    expect(state.invitations[0]?.status).toBe(InvitationStatus.PENDING);
    expect(state.memberships.filter((member) => member.userId === inviteeId && member.leftAt === null)).toHaveLength(
      1
    );
  });

  it('does not allow another user to accept or decline an invitation', async () => {
    seedInvitation('invitation-private');

    await expect(acceptClubInvitation('invitation-private', otherUserId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(declineClubInvitation('invitation-private', otherUserId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(state.invitations[0]?.status).toBe(InvitationStatus.PENDING);
  });

  it('allows the invitee to decline and the owner to cancel a pending invitation', async () => {
    seedInvitation('invitation-decline');
    await declineClubInvitation('invitation-decline', inviteeId);
    expect(state.invitations[0]?.status).toBe(InvitationStatus.DECLINED);
    expect(state.notify).toHaveBeenCalledTimes(1);
    expect(state.notify).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        recipientId: ownerId,
        actorId: inviteeId,
        type: NotificationType.CLUB_INVITATION_DECLINED,
        clubId,
        clubInvitationId: 'invitation-decline',
      })
    );

    seedInvitation('invitation-cancel');
    await expect(cancelClubInvitation('invitation-cancel', otherUserId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    state.memberships[0]!.role = ClubRole.MEMBER;
    await cancelClubInvitation('invitation-cancel', ownerId);
    expect(state.invitations[1]?.status).toBe(InvitationStatus.CANCELLED);
  });

  it('marks an expired invitation EXPIRED before rejecting acceptance', async () => {
    seedInvitation('invitation-expired', { expiresAt: new Date(Date.now() - 1) });

    await expect(acceptClubInvitation('invitation-expired', inviteeId)).rejects.toMatchObject({
      statusCode: 410,
      code: 'INVITATION_EXPIRED',
    });
    expect(state.invitations[0]?.status).toBe(InvitationStatus.EXPIRED);
    await expect(acceptClubInvitation('invitation-expired', inviteeId)).rejects.toMatchObject({
      statusCode: 410,
      code: 'INVITATION_EXPIRED',
    });
  });

  it('rejects invalid transitions and prevents concurrent double acceptance', async () => {
    seedInvitation('invitation-declined', { status: InvitationStatus.DECLINED });
    await expect(acceptClubInvitation('invitation-declined', inviteeId)).rejects.toMatchObject({
      statusCode: 409,
      code: 'NOT_PENDING',
    });

    seed();
    seedInvitation('invitation-double');
    const results = await Promise.allSettled([
      acceptClubInvitation('invitation-double', inviteeId),
      acceptClubInvitation('invitation-double', inviteeId),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(state.memberships.filter((member) => member.userId === inviteeId && member.leftAt === null)).toHaveLength(
      1
    );

    await expect(declineClubInvitation('invitation-double', inviteeId)).rejects.toMatchObject({
      code: 'NOT_PENDING',
    });
    await expect(cancelClubInvitation('invitation-double', ownerId)).rejects.toMatchObject({
      code: 'NOT_PENDING',
    });
  });

  it('marks an expired invitation encountered during decline or cancellation', async () => {
    seedInvitation('invitation-expired-decline', { expiresAt: new Date(Date.now() - 1) });
    await expect(declineClubInvitation('invitation-expired-decline', inviteeId)).rejects.toMatchObject({
      statusCode: 410,
    });
    expect(state.invitations[0]?.status).toBe(InvitationStatus.EXPIRED);

    seedInvitation('invitation-expired-cancel', { expiresAt: new Date(Date.now() - 1) });
    await expect(cancelClubInvitation('invitation-expired-cancel', ownerId)).rejects.toMatchObject({
      statusCode: 410,
    });
    expect(state.invitations[1]?.status).toBe(InvitationStatus.EXPIRED);
  });
});
