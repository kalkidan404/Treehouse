import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConversationType } from '@prisma/client';
import { ApiError } from '../src/lib/errors.js';

const mocks = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  joinUserToConversation: vi.fn(),
  isEligibleForPrivateConversation: vi.fn(),
  isBlockedBetween: vi.fn(),
  serializeConversationSummary: vi.fn(),
  storedConversation: null as unknown,
  tx: {
    conversation: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    conversationMember: {
      update: vi.fn(),
    },
  },
}));

vi.mock('../src/lib/prisma.js', () => ({ prisma: {} }));
vi.mock('../src/lib/tx.js', () => ({
  withTransaction: mocks.withTransaction,
}));
vi.mock('../src/policies/conversation.policy.js', () => ({
  isEligibleForPrivateConversation: mocks.isEligibleForPrivateConversation,
}));
vi.mock('../src/policies/block.policy.js', () => ({
  isBlockedBetween: mocks.isBlockedBetween,
}));
vi.mock('../src/services/notification.service.js', () => ({ notify: vi.fn() }));
vi.mock('../src/realtime/emit.js', () => ({ emitNewMessage: vi.fn() }));
vi.mock('../src/realtime/rooms.js', () => ({
  joinUserToConversation: mocks.joinUserToConversation,
}));
vi.mock('../src/serializers/conversation.serializer.js', () => ({
  serializeConversationSummary: mocks.serializeConversationSummary,
}));
vi.mock('../src/serializers/message.serializer.js', () => ({ serializeMessage: vi.fn() }));
vi.mock('../src/lib/storage.js', () => ({ storage: {} }));
vi.mock('../src/config/env.js', () => ({ env: { SUPABASE_PRIVATE_BUCKET: 'private' } }));

import {
  getOrCreatePrivateConversation,
  getOrCreatePrivateConversationInTransaction,
  withPrivateConversationConflictRetry,
} from '../src/services/conversation.service.js';

const USER_A = '00000000-0000-4000-8000-000000000001';
const USER_B = '00000000-0000-4000-8000-000000000002';
const OTHER_USER = '00000000-0000-4000-8000-000000000003';
const CONVERSATION_ID = '00000000-0000-4000-8000-000000000004';

interface TestConversation {
  id: string;
  type: ConversationType;
  pairKey: string;
  members: Array<{
    userId: string;
    leftAt: Date | null;
    user: { id: string; username: string; displayName: string; avatarPath: null };
  }>;
  messages: unknown[];
}

function makeConversation(pairKey: string, userIds: string[]): TestConversation {
  return {
    id: CONVERSATION_ID,
    type: ConversationType.PRIVATE,
    pairKey,
    members: userIds.map((userId) => ({
      userId,
      leftAt: null,
      user: {
        id: userId,
        username: `reader-${userId.slice(-1)}`,
        displayName: `Reader ${userId.slice(-1)}`,
        avatarPath: null,
      },
    })),
    messages: [],
  };
}

function canonicalPairKey(userAId: string, userBId: string) {
  return [userAId, userBId].sort().join(':');
}

describe('private conversation get-or-create', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.storedConversation = null;
    mocks.isEligibleForPrivateConversation.mockResolvedValue(true);
    mocks.isBlockedBetween.mockResolvedValue(false);
    mocks.tx.conversation.findUnique.mockImplementation(
      async ({ where }: { where: { pairKey: string } }) => {
        const stored = mocks.storedConversation as TestConversation | null;
        return stored?.pairKey === where.pairKey ? stored : null;
      }
    );
    mocks.tx.conversation.create.mockImplementation(
      async ({
        data,
      }: {
        data: {
          type: ConversationType;
          pairKey: string;
          members: { create: Array<{ userId: string }> };
        };
      }) => {
        if (mocks.storedConversation) {
          throw new ApiError(
            409,
            'CONVERSATION_EXISTS',
            'A private conversation already exists between these users.'
          );
        }
        const conversation = makeConversation(
          data.pairKey,
          data.members.create.map((member) => member.userId)
        );
        mocks.storedConversation = conversation;
        return conversation;
      }
    );
    mocks.tx.conversationMember.update.mockResolvedValue({});
    mocks.withTransaction.mockImplementation(
      async (callback: (tx: unknown, ctx: unknown) => Promise<unknown>) => {
        const hooks: Array<() => void | Promise<void>> = [];
        const result = await callback(mocks.tx, {
          afterCommit: (hook: () => void | Promise<void>) => hooks.push(hook),
        });
        for (const hook of hooks) await hook();
        return result;
      }
    );
    mocks.serializeConversationSummary.mockImplementation(
      (conversation: TestConversation, viewerId: string) => ({
        id: conversation.id,
        type: conversation.type,
        otherUser: conversation.members.find((member) => member.userId !== viewerId)?.user,
      })
    );
  });

  it('refuses creation without an accepted friendship or book request', async () => {
    mocks.isEligibleForPrivateConversation.mockResolvedValueOnce(false);

    await expect(getOrCreatePrivateConversation(USER_A, USER_B)).rejects.toMatchObject({
      statusCode: 403,
      code: 'NOT_ELIGIBLE',
    });

    expect(mocks.isEligibleForPrivateConversation).toHaveBeenCalledWith(USER_A, USER_B, mocks.tx);
    expect(mocks.withTransaction).toHaveBeenCalledTimes(1);
    expect(mocks.tx.conversation.create).not.toHaveBeenCalled();
  });

  it('rechecks eligibility before returning an existing conversation', async () => {
    await getOrCreatePrivateConversation(USER_A, USER_B);
    mocks.isEligibleForPrivateConversation.mockResolvedValueOnce(false);

    await expect(getOrCreatePrivateConversation(USER_A, USER_B)).rejects.toMatchObject({
      statusCode: 403,
      code: 'NOT_ELIGIBLE',
    });

    expect(mocks.isEligibleForPrivateConversation).toHaveBeenCalledTimes(2);
  });

  it('uses the same canonical pair key in either user order', async () => {
    const first = await getOrCreatePrivateConversation(USER_A, USER_B);
    const reverse = await getOrCreatePrivateConversation(USER_B, USER_A);

    expect(first.id).toBe(reverse.id);
    expect(mocks.tx.conversation.create).toHaveBeenCalledTimes(1);
    expect(mocks.tx.conversation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pairKey: canonicalPairKey(USER_A, USER_B),
          members: { create: [{ userId: USER_A }, { userId: USER_B }] },
        }),
      })
    );
    expect(mocks.isEligibleForPrivateConversation).toHaveBeenCalledTimes(2);
  });

  it('reuses one conversation for successive accepted relationship types in the same transaction', async () => {
    const context = { afterCommit: vi.fn() };
    const first = await getOrCreatePrivateConversationInTransaction(
      mocks.tx as never,
      context,
      USER_A,
      USER_B
    );
    const second = await getOrCreatePrivateConversationInTransaction(
      mocks.tx as never,
      context,
      USER_B,
      USER_A
    );

    expect(first.id).toBe(second.id);
    expect(mocks.tx.conversation.create).toHaveBeenCalledTimes(1);
    expect(mocks.isEligibleForPrivateConversation).toHaveBeenCalledTimes(2);
  });

  it('retries the whole operation only after a canonical pair-key collision', async () => {
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(
        new ApiError(409, 'CONVERSATION_EXISTS', 'A private conversation already exists.')
      )
      .mockResolvedValue('conversation-id');

    await expect(withPrivateConversationConflictRetry(operation)).resolves.toBe(
      'conversation-id'
    );
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('recovers concurrent duplicate creation by reusing the unique pair-key winner', async () => {
    let firstReads = 0;
    let releaseReads!: () => void;
    const readsReady = new Promise<void>((resolve) => {
      releaseReads = resolve;
    });
    mocks.tx.conversation.findUnique.mockImplementation(
      async ({ where }: { where: { pairKey: string } }) => {
        const stored = mocks.storedConversation as TestConversation | null;
        const snapshot = stored?.pairKey === where.pairKey ? stored : null;
        if (firstReads < 2) {
          firstReads += 1;
          if (firstReads === 2) releaseReads();
          await readsReady;
        }
        return snapshot;
      }
    );

    const [fromA, fromB] = await Promise.all([
      getOrCreatePrivateConversation(USER_A, USER_B),
      getOrCreatePrivateConversation(USER_B, USER_A),
    ]);

    const conversation = mocks.storedConversation as TestConversation;
    const memberIds = conversation.members.map((member) => member.userId);
    expect(fromA.id).toBe(fromB.id);
    expect(new Set(memberIds)).toEqual(new Set([USER_A, USER_B]));
    expect(memberIds).toHaveLength(2);
    expect(mocks.tx.conversation.create).toHaveBeenCalledTimes(2);
    expect(mocks.tx.conversation.findUnique).toHaveBeenCalledTimes(3);
  });

  it('rejects a stored private conversation that does not contain exactly the user pair', async () => {
    mocks.storedConversation = makeConversation(
      canonicalPairKey(USER_A, USER_B),
      [USER_A, USER_B, OTHER_USER]
    );

    await expect(getOrCreatePrivateConversation(USER_A, USER_B)).rejects.toMatchObject({
      statusCode: 500,
      code: 'CONVERSATION_INTEGRITY_ERROR',
    });

    expect(mocks.tx.conversation.create).not.toHaveBeenCalled();
    expect(mocks.tx.conversationMember.update).not.toHaveBeenCalled();
  });

  it('rejects self-conversations', async () => {
    await expect(getOrCreatePrivateConversation(USER_A, USER_A)).rejects.toMatchObject({
      statusCode: 400,
      code: 'SELF_CONVERSATION',
    });
    await expect(getOrCreatePrivateConversation(USER_A, USER_A.toUpperCase())).rejects.toMatchObject({
      statusCode: 400,
      code: 'SELF_CONVERSATION',
    });
    expect(mocks.isEligibleForPrivateConversation).not.toHaveBeenCalled();
  });

  it('supports lean idOnly + skipEligibilityCheck for trusted internal callers while still validating pair integrity and scheduling afterCommit', async () => {
    const afterCommitHooks: Array<() => void | Promise<void>> = [];
    const context = { afterCommit: (hook: () => void | Promise<void>) => afterCommitHooks.push(hook) };

    const result = await getOrCreatePrivateConversationInTransaction(
      mocks.tx as never,
      context,
      USER_A,
      USER_B,
      { skipEligibilityCheck: true, idOnly: true }
    );

    expect(result).toEqual({ id: CONVERSATION_ID });
    expect(mocks.isEligibleForPrivateConversation).not.toHaveBeenCalled();
    expect(mocks.serializeConversationSummary).not.toHaveBeenCalled();
    expect(mocks.tx.conversation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        select: {
          id: true,
          type: true,
          members: { select: { userId: true, leftAt: true } },
        },
      })
    );
    for (const hook of afterCommitHooks) await hook();
    expect(mocks.joinUserToConversation).toHaveBeenCalledWith(USER_A, CONVERSATION_ID);
    expect(mocks.joinUserToConversation).toHaveBeenCalledWith(USER_B, CONVERSATION_ID);
  });

  it('always runs eligibility checks for ordinary getOrCreatePrivateConversation callers', async () => {
    mocks.isEligibleForPrivateConversation.mockResolvedValueOnce(false);
    mocks.isBlockedBetween.mockResolvedValueOnce(false);

    await expect(getOrCreatePrivateConversation(USER_A, USER_B)).rejects.toMatchObject({
      statusCode: 403,
      code: 'NOT_ELIGIBLE',
    });
    expect(mocks.isEligibleForPrivateConversation).toHaveBeenCalledTimes(1);
    expect(mocks.tx.conversation.findUnique).not.toHaveBeenCalled();
  });
});
