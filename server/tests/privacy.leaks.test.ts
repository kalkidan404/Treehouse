import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClubVisibility, MembershipPolicy, NotificationType } from '@prisma/client';

const mocks = vi.hoisted(() => ({
  clubFindMany: vi.fn(),
  clubFindUnique: vi.fn(),
  clubMemberFindFirst: vi.fn(),
  conversationMemberFindFirst: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock('../src/lib/prisma.js', () => {
  const tx = {
    bookClub: {
      findMany: mocks.clubFindMany,
      findUnique: mocks.clubFindUnique,
    },
    clubMember: {
      findFirst: mocks.clubMemberFindFirst,
    },
    conversationMember: {
      findFirst: mocks.conversationMemberFindFirst,
      findUnique: mocks.conversationMemberFindFirst,
    },
    clubJoinRequest: {
      findFirst: vi.fn().mockResolvedValue(null),
    },
    clubInvitation: {
      findFirst: vi.fn().mockResolvedValue(null),
    },
  };
  return {
    prisma: {
      ...tx,
      $transaction: vi.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
    },
  };
});

vi.mock('../src/config/env.js', () => ({
  env: {
    SUPABASE_PUBLIC_BUCKET: 'public-bucket',
    SUPABASE_PRIVATE_BUCKET: 'private-bucket',
  },
}));

vi.mock('../src/lib/storage.js', () => ({
  storage: {
    createSignedUrl: mocks.createSignedUrl,
  },
}));

import { listPublicClubs, getClubDetail } from '../src/services/club.service.js';
import { serializeNotification } from '../src/serializers/notification.serializer.js';
import { listConversationMessages } from '../src/services/conversation.service.js';
import { joinSocketToConversation } from '../src/realtime/rooms.js';

describe('T-131 club visibility and privacy leak prevention', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('never returns private clubs in discovery even with search filters', async () => {
    mocks.clubFindMany.mockResolvedValue([]);
    await listPublicClubs({ q: 'secret', limit: 24 });

    expect(mocks.clubFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          visibility: ClubVisibility.PUBLIC,
        }),
      })
    );
  });

  it('denies private club detail and signed cover URLs to non-members and former members', async () => {
    mocks.clubFindUnique.mockResolvedValue({
      id: 'priv-club',
      name: 'Secret Society',
      description: 'Hidden',
      coverPath: 'clubs/private/priv-club/cover.webp',
      visibility: ClubVisibility.PRIVATE,
      membershipPolicy: null,
      creatorId: 'owner-1',
      creator: { id: 'owner-1', username: 'owner', displayName: 'Owner' },
      genres: [],
      conversation: { id: 'conv-priv' },
      _count: { members: 3 },
    });
    mocks.clubMemberFindFirst.mockResolvedValue(null);

    await expect(getClubDetail('priv-club', 'non-member')).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    expect(mocks.createSignedUrl).not.toHaveBeenCalled();
  });

  it('omits private club names from serialized notifications', () => {
    const dto = serializeNotification({
      id: 'notif-1',
      type: NotificationType.CLUB_JOIN_REQUEST_CANCELLED,
      recipientId: 'user-1',
      actorId: 'owner-1',
      actor: { id: 'owner-1', username: 'owner', displayName: 'Owner', avatarPath: null },
      clubId: 'priv-club',
      club: { id: 'priv-club', name: 'Secret Society', visibility: ClubVisibility.PRIVATE },
      invitationId: null,
      bookRequestId: null,
      friendshipRequestId: null,
      conversationId: null,
      readAt: null,
      createdAt: new Date(),
    });

    expect(dto.text).not.toContain('Secret Society');
  });

  it('denies private conversation reads and realtime subscriptions to non-participants', async () => {
    mocks.conversationMemberFindFirst.mockResolvedValue(null);

    await expect(listConversationMessages('private-conv-1', 'stranger')).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    const join = vi.fn();
    expect(
      await joinSocketToConversation(
        { data: { userId: 'stranger' }, join, leave: vi.fn() },
        '00000000-0000-4000-8000-000000000002'
      )
    ).toBe(false);
    expect(join).not.toHaveBeenCalled();
  });
});
