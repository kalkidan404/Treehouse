import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClubMemberStatus, ClubRole, ClubVisibility, ConversationType, MembershipPolicy } from '@prisma/client';

const state = vi.hoisted(() => ({
  clubs: [] as Array<Record<string, any>>,
  memberships: [] as Array<Record<string, any>>,
  conversations: [] as Array<Record<string, any>>,
  conversationMembers: [] as Array<Record<string, any>>,
  genres: [] as Array<Record<string, any>>,
  nextId: 0,
  transactionCount: 0,
  conversationError: null as Error | null,
}));

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    clubMember: {
      findFirst: async ({ where }: { where: Record<string, any> }) =>
        state.memberships.find((membership) =>
          Object.entries(where).every(([key, value]) => membership[key] === value)
        ) ?? null,
    },
  },
}));

vi.mock('../src/lib/tx.js', () => ({
  withTransaction: async (callback: (tx: Record<string, any>, context: Record<string, any>) => Promise<unknown>) => {
    state.transactionCount += 1;
    const snapshot = structuredClone({
      clubs: state.clubs,
      memberships: state.memberships,
      conversations: state.conversations,
      conversationMembers: state.conversationMembers,
      genres: state.genres,
      nextId: state.nextId,
    });
    const tx = {
      bookClub: {
        create: async ({ data }: { data: Record<string, any> }) => {
          const club = { id: `club-${++state.nextId}`, ...data };
          state.clubs.push(club);
          return club;
        },
        findUnique: async ({ where }: { where: { id: string } }) => {
          const club = state.clubs.find((item) => item.id === where.id);
          if (!club) return null;
          return {
            ...club,
            creator: { id: club.creatorId, username: 'reader', displayName: 'Reader' },
            members: state.memberships
              .filter(
                (membership) =>
                  membership.clubId === club.id &&
                  membership.role === ClubRole.OWNER &&
                  membership.status === ClubMemberStatus.ACTIVE &&
                  membership.leftAt === null
              )
              .map((membership) => ({ userId: membership.userId })),
            genres: state.genres.filter((genre) => genre.clubId === club.id),
            conversation: state.conversations.find((item) => item.clubId === club.id) ?? null,
            _count: {
              members: state.memberships.filter(
                (membership) =>
                  membership.clubId === club.id &&
                  membership.status === ClubMemberStatus.ACTIVE &&
                  membership.leftAt === null
              ).length,
            },
          };
        },
      },
      clubGenre: {
        createMany: async ({ data }: { data: Array<Record<string, any>> }) => {
          state.genres.push(...data);
        },
      },
      clubMember: {
        create: async ({ data }: { data: Record<string, any> }) => {
          const membership = { id: `membership-${++state.nextId}`, joinedAt: new Date(), leftAt: null, ...data };
          state.memberships.push(membership);
          return membership;
        },
        findFirst: async ({ where }: { where: Record<string, any> }) =>
          state.memberships.find((membership) =>
            Object.entries(where).every(([key, value]) => membership[key] === value)
          ) ?? null,
        findMany: async ({ where }: { where: Record<string, any> }) =>
          state.memberships.filter((membership) =>
            Object.entries(where).every(([key, value]) => membership[key] === value)
          ),
        update: async ({ where, data }: { where: { id: string }; data: Record<string, any> }) => {
          const membership = state.memberships.find((item) => item.id === where.id);
          if (!membership) throw new Error('Membership not found.');
          Object.assign(membership, data);
          return membership;
        },
      },
      conversation: {
        create: async ({ data }: { data: Record<string, any> }) => {
          if (state.conversationError) throw state.conversationError;
          if (state.conversations.some((item) => item.clubId === data.clubId)) {
            throw new Error('A conversation already exists for this club.');
          }
          const conversation = { id: `conversation-${++state.nextId}`, ...data };
          state.conversations.push(conversation);
          return conversation;
        },
      },
      conversationMember: {
        create: async ({ data }: { data: Record<string, any> }) => {
          const member = { id: `conversation-member-${++state.nextId}`, leftAt: null, ...data };
          state.conversationMembers.push(member);
          return member;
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
          const member = state.conversationMembers.find(
            (item) => item.conversationId === key.conversationId && item.userId === key.userId
          );
          if (member) Object.assign(member, update);
          else state.conversationMembers.push({ id: `conversation-member-${++state.nextId}`, ...create });
        },
      },
      block: { findFirst: async () => null },
      $executeRawUnsafe: async () => undefined,
      $queryRawUnsafe: async () => [],
    };
    try {
      return await callback(tx, { afterCommit: () => undefined });
    } catch (error) {
      Object.assign(state, snapshot);
      throw error;
    }
  },
  lockRow: async () => undefined,
}));

vi.mock('../src/lib/storage.js', () => ({ storage: {} }));
vi.mock('../src/lib/images.js', () => ({ processClubCoverImage: vi.fn() }));
vi.mock('../src/config/env.js', () => ({ env: {} }));
vi.mock('../src/services/notification.service.js', () => ({ notify: vi.fn() }));
vi.mock('../src/realtime/rooms.js', () => ({
  joinUserToConversation: vi.fn(),
  revokeUserFromConversation: vi.fn(),
}));

import { createClub } from '../src/services/club.service.js';
import { joinOpenClub, leaveClub } from '../src/services/clubMembership.service.js';
import { createClubSchema } from '../src/schemas/club.schema.js';

const creatorId = '00000000-0000-4000-8000-000000000001';
const memberId = '00000000-0000-4000-8000-000000000002';

function createInput(visibility: ClubVisibility, membershipPolicy?: MembershipPolicy | null) {
  return {
    name: 'Reading Circle',
    description: 'A place to read together.',
    visibility,
    ...(membershipPolicy !== undefined ? { membershipPolicy } : {}),
  };
}

describe('club creation', () => {
  beforeEach(() => {
    state.clubs = [];
    state.memberships = [];
    state.conversations = [];
    state.conversationMembers = [];
    state.genres = [];
    state.nextId = 0;
    state.transactionCount = 0;
    state.conversationError = null;
  });

  it('creates the club, active OWNER membership, and one conversation with the creator', async () => {
    const result = await createClub(creatorId, createInput(ClubVisibility.PUBLIC));

    expect(result.role).toBe(ClubRole.OWNER);
    expect(result.isMember).toBe(true);
    expect(result.conversationId).toBe(state.conversations[0].id);
    expect(state.memberships).toHaveLength(1);
    expect(state.memberships[0]).toMatchObject({
      clubId: state.clubs[0].id,
      userId: creatorId,
      role: ClubRole.OWNER,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
    });
    expect(state.conversations).toHaveLength(1);
    expect(state.conversations[0]).toMatchObject({
      type: ConversationType.CLUB,
      clubId: state.clubs[0].id,
    });
    expect(state.conversationMembers).toEqual([
      expect.objectContaining({ conversationId: state.conversations[0].id, userId: creatorId }),
    ]);
    expect(state.transactionCount).toBe(1);
  });

  it('defaults public clubs to APPROVAL_REQUIRED', async () => {
    const result = await createClub(creatorId, createInput(ClubVisibility.PUBLIC));

    expect(state.clubs[0].membershipPolicy).toBe(MembershipPolicy.APPROVAL_REQUIRED);
    expect(result.membershipPolicy).toBe(MembershipPolicy.APPROVAL_REQUIRED);
  });

  it('accepts a public-club request with no explicit membership policy', () => {
    expect(
      createClubSchema.safeParse({
        name: 'Reading Circle',
        description: 'A place to read together.',
        visibility: ClubVisibility.PUBLIC,
      }).success
    ).toBe(true);
  });

  it('stores NULL membership policy for private clubs', async () => {
    const result = await createClub(creatorId, createInput(ClubVisibility.PRIVATE));

    expect(state.clubs[0].membershipPolicy).toBeNull();
    expect(result.membershipPolicy).toBeNull();
  });

  it('rejects private clubs with OPEN membership policy', async () => {
    await expect(
      createClub(creatorId, createInput(ClubVisibility.PRIVATE, MembershipPolicy.OPEN))
    ).rejects.toMatchObject({ code: 'INVALID_MEMBERSHIP_POLICY' });

    expect(state.clubs).toHaveLength(0);
    expect(
      createClubSchema.safeParse({
        name: 'Reading Circle',
        description: 'A place to read together.',
        visibility: ClubVisibility.PRIVATE,
        membershipPolicy: MembershipPolicy.OPEN,
      }).success
    ).toBe(false);
  });

  it('rolls back all club creation records when conversation creation fails', async () => {
    state.conversationError = new Error('Conversation creation failed.');

    await expect(createClub(creatorId, createInput(ClubVisibility.PUBLIC))).rejects.toThrow(
      'Conversation creation failed.'
    );

    expect(state.clubs).toHaveLength(0);
    expect(state.memberships).toHaveLength(0);
    expect(state.conversations).toHaveLength(0);
    expect(state.conversationMembers).toHaveLength(0);
  });

  it('creates exactly one conversation for a club', async () => {
    const result = await createClub(creatorId, createInput(ClubVisibility.PUBLIC));

    expect(state.conversations.filter((item) => item.clubId === result.id)).toHaveLength(1);
  });
});

describe('club membership history', () => {
  beforeEach(() => {
    state.clubs = [
      {
        id: 'club-history',
        visibility: ClubVisibility.PUBLIC,
        membershipPolicy: MembershipPolicy.OPEN,
        conversation: { id: 'conversation-history' },
      },
    ];
    state.memberships = [
      {
        id: 'membership-before-leave',
        clubId: 'club-history',
        userId: memberId,
        role: ClubRole.MEMBER,
        status: ClubMemberStatus.ACTIVE,
        leftAt: null,
        joinedAt: new Date('2026-01-01T00:00:00.000Z'),
        club: { conversation: { id: 'conversation-history' } },
      },
      {
        id: 'membership-history-owner',
        clubId: 'club-history',
        userId: creatorId,
        role: ClubRole.OWNER,
        status: ClubMemberStatus.ACTIVE,
        leftAt: null,
      },
    ];
    state.conversations = [];
    state.conversationMembers = [
      { id: 'conversation-member-history', conversationId: 'conversation-history', userId: memberId, leftAt: null },
    ];
    state.genres = [];
    state.nextId = 0;
    state.transactionCount = 0;
    state.conversationError = null;
  });

  it('preserves the prior membership row when a member leaves and rejoins', async () => {
    await leaveClub('club-history', memberId);
    const originalMembership = state.memberships[0];

    expect(originalMembership.status).toBe(ClubMemberStatus.LEFT);
    expect(originalMembership.leftAt).toBeInstanceOf(Date);

    await joinOpenClub('club-history', memberId);

    expect(state.memberships).toHaveLength(3);
    expect(state.memberships[0]).toBe(originalMembership);
    expect(state.memberships[0].status).toBe(ClubMemberStatus.LEFT);
    expect(state.memberships[0].leftAt).toBeInstanceOf(Date);
    expect(state.memberships[2]).toMatchObject({
      clubId: 'club-history',
      userId: memberId,
      role: ClubRole.MEMBER,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
    });
  });
});
