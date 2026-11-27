import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConversationType } from '@prisma/client';

const mocks = vi.hoisted(() => ({
  memberFindFirst: vi.fn(),
  messageFindMany: vi.fn(),
  revokeUserFromConversation: vi.fn(),
}));

vi.mock('../src/lib/prisma.js', () => {
  const tx = {
    conversationMember: {
      findFirst: mocks.memberFindFirst,
      findUnique: mocks.memberFindFirst,
    },
    message: {
      findMany: mocks.messageFindMany,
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

vi.mock('../src/realtime/emit.js', () => ({
  emitNewMessage: vi.fn(),
}));

import { listConversationMessages } from '../src/services/conversation.service.js';
import { joinSocketToConversation } from '../src/realtime/rooms.js';

describe('T-107 club group messaging & OD-23 history visibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows a newly joined active member of an OPEN public club to read pre-join history', async () => {
    const joinedAt = new Date('2026-11-26T12:00:00.000Z');
    const preJoinMsgAt = new Date('2026-11-20T09:00:00.000Z');

    mocks.memberFindFirst.mockResolvedValue({
      id: 'cm-new',
      conversationId: 'club-conv-1',
      userId: 'new-member',
      joinedAt,
      leftAt: null,
      conversation: { id: 'club-conv-1', type: ConversationType.CLUB },
    });

    mocks.messageFindMany.mockResolvedValue([
      {
        id: 'msg-pre-join',
        conversationId: 'club-conv-1',
        senderId: 'owner-1',
        body: 'Welcome thread posted before you joined',
        createdAt: preJoinMsgAt,
        sender: { id: 'owner-1', username: 'owner', displayName: 'Owner', avatarPath: null },
      },
    ]);

    const result = await listConversationMessages('club-conv-1', 'new-member');

    expect(result.items).toHaveLength(1);
    expect(result.items[0].body).toBe('Welcome thread posted before you joined');
    expect(mocks.messageFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { conversationId: 'club-conv-1' },
      })
    );
  });

  it('denies non-members and former members from reading club history or subscribing to realtime updates', async () => {
    mocks.memberFindFirst.mockResolvedValue(null);

    await expect(listConversationMessages('club-conv-1', 'former-or-stranger')).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });

    const join = vi.fn();
    const allowed = await joinSocketToConversation(
      { data: { userId: 'former-or-stranger' }, join, leave: vi.fn() },
      '00000000-0000-4000-8000-000000000001'
    );
    expect(allowed).toBe(false);
    expect(join).not.toHaveBeenCalled();
  });
});
