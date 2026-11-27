import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequestStatus } from '@prisma/client';

const state = vi.hoisted(() => ({
  request: null as null | {
    id: string;
    ownerId: string;
    requesterId: string;
    status: RequestStatus;
    listing: { images: unknown[] };
    requester: { id: string; username: string; displayName: string; avatarPath: null };
    owner: { id: string; username: string; displayName: string; avatarPath: null };
  },
  transaction: null as object | null,
  conversationCalls: [] as Array<{
    tx: object;
    ownerId: string;
    requesterId: string;
    options?: unknown;
  }>,
  findUniqueArgs: [] as Array<unknown>,
  blockCalls: [] as Array<{ userA: string; userB: string; client: unknown }>,
  conversationError: null as Error | null,
  notifications: [] as Array<{ type: string }>,
}));

vi.mock('../src/lib/prisma.js', () => ({ prisma: {} }));
vi.mock('../src/lib/tx.js', () => ({
  withTransaction: async (callback: (tx: object, context: object) => Promise<unknown>) => {
    const tx = {
      bookRequest: {
        findUnique: async (args: unknown) => {
          state.findUniqueArgs.push(args);
          return state.request;
        },
        update: async ({ data }: { data: { status: RequestStatus } }) => {
          if (!state.request) throw new Error('Missing request fixture.');
          state.request.status = data.status;
          return state.request;
        },
      },
    };
    state.transaction = tx;
    const requestSnapshot = structuredClone(state.request);
    const notificationCount = state.notifications.length;
    try {
      return await callback(tx, { afterCommit: () => undefined });
    } catch (error) {
      state.request = requestSnapshot;
      state.notifications.length = notificationCount;
      throw error;
    }
  },
  lockRow: vi.fn(),
}));
vi.mock('../src/policies/block.policy.js', () => ({
  isBlockedBetween: vi.fn(async (userA: string, userB: string, client?: unknown) => {
    state.blockCalls.push({ userA, userB, client });
    return false;
  }),
}));
vi.mock('../src/services/notification.service.js', () => ({
  notify: vi.fn(async (_tx: unknown, _context: unknown, notification: { type: string }) => {
    state.notifications.push(notification);
  }),
}));
vi.mock('../src/services/conversation.service.js', () => ({
  getOrCreatePrivateConversationInTransaction: vi.fn(
    async (
      tx: object,
      _context: object,
      ownerId: string,
      requesterId: string,
      options?: unknown
    ) => {
      state.conversationCalls.push({ tx, ownerId, requesterId, options });
      if (state.conversationError) throw state.conversationError;
      return { id: 'conversation-id' };
    }
  ),
  withPrivateConversationConflictRetry: vi.fn((operation: () => Promise<unknown>) => operation()),
}));
vi.mock('../src/serializers/request.serializer.js', () => ({
  serializeBookRequest: (request: unknown) => request,
}));

import {
  acceptBookRequest,
  cancelBookRequest,
  rejectBookRequest,
} from '../src/services/request.service.js';

const OWNER_ID = '00000000-0000-4000-8000-000000000001';
const REQUESTER_ID = '00000000-0000-4000-8000-000000000002';
const REQUEST_ID = '00000000-0000-4000-8000-000000000003';

describe('book request conversation acceptance', () => {
  beforeEach(() => {
    state.request = {
      id: REQUEST_ID,
      ownerId: OWNER_ID,
      requesterId: REQUESTER_ID,
      status: RequestStatus.PENDING,
      listing: { images: [] },
      requester: {
        id: REQUESTER_ID,
        username: 'requester',
        displayName: 'Requester',
        avatarPath: null,
      },
      owner: { id: OWNER_ID, username: 'owner', displayName: 'Owner', avatarPath: null },
    };
    state.transaction = null;
    state.conversationCalls = [];
    state.findUniqueArgs = [];
    state.blockCalls = [];
    state.conversationError = null;
    state.notifications = [];
  });

  it('accepts a book request and opens its conversation in the same transaction', async () => {
    const result = await acceptBookRequest(REQUEST_ID, OWNER_ID);

    expect(result.conversationId).toBe('conversation-id');
    expect(state.request?.status).toBe(RequestStatus.ACCEPTED);
    expect(state.findUniqueArgs[0]).toEqual({
      where: { id: REQUEST_ID },
      select: { id: true, ownerId: true, requesterId: true, status: true },
    });
    expect(state.blockCalls).toEqual([
      { userA: OWNER_ID, userB: REQUESTER_ID, client: state.transaction },
    ]);
    expect(state.conversationCalls).toEqual([
      {
        tx: state.transaction,
        ownerId: OWNER_ID,
        requesterId: REQUESTER_ID,
        options: { skipEligibilityCheck: true, idOnly: true },
      },
    ]);
  });

  it.each([
    ['reject', rejectBookRequest, RequestStatus.REJECTED, OWNER_ID],
    ['cancel', cancelBookRequest, RequestStatus.CANCELLED, REQUESTER_ID],
  ])('%s does not create a conversation', async (_label, operation, status, actorId) => {
    await operation(REQUEST_ID, actorId);

    expect(state.request?.status).toBe(status);
    expect(state.conversationCalls).toHaveLength(0);
  });

  it('rolls back acceptance and notifications if conversation creation fails', async () => {
    state.conversationError = new Error('conversation creation failed');

    await expect(acceptBookRequest(REQUEST_ID, OWNER_ID)).rejects.toThrow(
      'conversation creation failed'
    );

    expect(state.request?.status).toBe(RequestStatus.PENDING);
    expect(state.notifications).toHaveLength(0);
    expect(state.conversationCalls).toHaveLength(1);
  });
});
