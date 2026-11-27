import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequestStatus } from '@prisma/client';
import { prisma } from '../src/lib/prisma.js';
import { ApiError } from '../src/lib/errors.js';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  getRelationship,
  rejectFriendRequest,
  sendFriendRequest,
} from '../src/services/friendship.service.js';

interface TestUser {
  id: string;
  status: string;
  username: string;
  displayName: string;
  avatarPath: null;
}

interface TestRequest {
  id: string;
  senderId: string;
  recipientId: string;
  status: RequestStatus;
  createdAt: Date;
  respondedAt: Date | null;
  sender: TestUser;
  recipient: TestUser;
}

interface TestFriendship {
  id: string;
  userLowId: string;
  userHighId: string;
  createdAt: Date;
  userLow: TestUser;
  userHigh: TestUser;
}

interface RequestWhere {
  status?: RequestStatus;
  senderId?: string;
  recipientId?: string;
  OR?: RequestWhere[];
}

const state = vi.hoisted(() => ({
  users: [] as TestUser[],
  requests: [] as TestRequest[],
  friendships: [] as TestFriendship[],
  notifications: [] as Array<{
    recipientId: string;
    actorId: string;
    type: string;
    friendRequestId?: string;
  }>,
  nextRequestId: 0,
  nextFriendshipId: 0,
  lockTails: new Map<string, Promise<void>>(),
  releases: new WeakMap<object, Array<() => void>>(),
  transactions: [] as object[],
  conversationCalls: [] as Array<{ tx: object; userAId: string; userBId: string }>,
  conversationError: null as Error | null,
  makeTransaction: () => ({}),
}));

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    friendship: { findUnique: vi.fn() },
    friendshipRequest: { findFirst: vi.fn(), findUnique: vi.fn() },
  },
}));

vi.mock('../src/lib/tx.js', () => ({
  withTransaction: async (callback: (tx: object, context: object) => Promise<unknown>) => {
    const tx = state.makeTransaction();
    state.transactions.push(tx);
    state.releases.set(tx, []);
    const snapshot = {
      requests: structuredClone(state.requests),
      friendships: structuredClone(state.friendships),
      notifications: structuredClone(state.notifications),
    };
    try {
      return await callback(tx, { afterCommit: () => undefined });
    } catch (error) {
      state.requests = snapshot.requests;
      state.friendships = snapshot.friendships;
      state.notifications = snapshot.notifications;
      throw error;
    } finally {
      for (const release of (state.releases.get(tx) ?? []).reverse()) release();
    }
  },
  lockRow: async (tx: object, table: string, id: string) => {
    const key = `${table}:${id}`;
    const previous = state.lockTails.get(key) ?? Promise.resolve();
    let release!: () => void;
    const lock = new Promise<void>((resolve) => {
      release = resolve;
    });
    state.lockTails.set(key, previous.then(() => lock));
    await previous;
    state.releases.get(tx)?.push(release);
  },
}));

vi.mock('../src/policies/block.policy.js', () => ({
  isBlockedBetween: vi.fn(async () => false),
}));
vi.mock('../src/services/notification.service.js', () => ({
  notify: vi.fn(async (_tx: unknown, _context: unknown, notification: {
    recipientId: string;
    actorId: string;
    type: string;
    friendRequestId?: string;
  }) => {
    state.notifications.push(notification);
  }),
}));
vi.mock('../src/services/conversation.service.js', () => ({
  getOrCreatePrivateConversationInTransaction: vi.fn(
    async (tx: object, _context: object, userAId: string, userBId: string) => {
      state.conversationCalls.push({ tx, userAId, userBId });
      if (state.conversationError) throw state.conversationError;
      return { id: 'conversation-id' };
    }
  ),
  withPrivateConversationConflictRetry: vi.fn((operation: () => Promise<unknown>) => operation()),
}));
vi.mock('../src/serializers/friendship.serializer.js', () => ({
  serializeFriendship: (friendship: TestFriendship, viewerId: string) => ({
    id: friendship.id,
    friend: friendship.userLowId === viewerId ? friendship.userHigh : friendship.userLow,
    createdAt: friendship.createdAt.toISOString(),
  }),
  serializeFriendshipRequest: (request: TestRequest) => request,
}));

function findRequest(where: RequestWhere) {
  return state.requests.find((request) => {
    if (where.status && request.status !== where.status) return false;
    if (where.senderId && request.senderId !== where.senderId) return false;
    if (where.recipientId && request.recipientId !== where.recipientId) return false;
    if (where.OR && !where.OR.some((condition) => matchesRequest(request, condition))) return false;
    return true;
  });
}

function matchesRequest(request: TestRequest, where: RequestWhere) {
  if (where.status && request.status !== where.status) return false;
  if (where.senderId && request.senderId !== where.senderId) return false;
  if (where.recipientId && request.recipientId !== where.recipientId) return false;
  return true;
}

function friendshipFor(lowId: string, highId: string) {
  return state.friendships.find(
    (friendship) => friendship.userLowId === lowId && friendship.userHighId === highId
  );
}

function hydrateRequest(request: Omit<TestRequest, 'sender' | 'recipient'>): TestRequest {
  const sender = state.users.find((user) => user.id === request.senderId);
  const recipient = state.users.find((user) => user.id === request.recipientId);
  if (!sender || !recipient) throw new Error('Request fixture users must exist.');
  return { ...request, sender, recipient };
}

function createTransaction() {
  return {
    user: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        state.users.find((user) => user.id === where.id) ?? null,
    },
    friendship: {
      findUnique: async ({
        where,
      }: {
        where: { userLowId_userHighId: { userLowId: string; userHighId: string } };
      }) =>
        friendshipFor(
          where.userLowId_userHighId.userLowId,
          where.userLowId_userHighId.userHighId
        ) ?? null,
      upsert: async ({
        where,
        create,
      }: {
        where: { userLowId_userHighId: { userLowId: string; userHighId: string } };
        create: { userLowId: string; userHighId: string };
      }) => {
        const existing = friendshipFor(
          where.userLowId_userHighId.userLowId,
          where.userLowId_userHighId.userHighId
        );
        if (existing) return existing;
        const friendship: TestFriendship = {
          ...create,
          id: `friendship-${++state.nextFriendshipId}`,
          createdAt: new Date(),
          userLow: state.users.find((user) => user.id === create.userLowId)!,
          userHigh: state.users.find((user) => user.id === create.userHighId)!,
        };
        state.friendships.push(friendship);
        return friendship;
      },
    },
    friendshipRequest: {
      findFirst: async ({ where }: { where: RequestWhere }) => findRequest(where) ?? null,
      findUnique: async ({ where }: { where: { id: string } }) =>
        state.requests.find((request) => request.id === where.id) ?? null,
      create: async ({
        data,
      }: {
        data: { senderId: string; recipientId: string; status: RequestStatus };
      }) => {
        const request = hydrateRequest({
          ...data,
          id: `request-${++state.nextRequestId}`,
          createdAt: new Date(),
          respondedAt: null,
        });
        state.requests.push(request);
        return request;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { status: RequestStatus; respondedAt: Date };
      }) => {
        const request = state.requests.find((item) => item.id === where.id);
        if (!request) throw new Error('Request fixture not found.');
        request.status = data.status;
        request.respondedAt = data.respondedAt;
        return request;
      },
    },
  };
}

const USER_A = '00000000-0000-4000-8000-000000000001';
const USER_B = '00000000-0000-4000-8000-000000000002';

describe('friendship service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.users = [
      { id: USER_A, status: 'ACTIVE', username: 'reader-a', displayName: 'Reader A', avatarPath: null },
      { id: USER_B, status: 'ACTIVE', username: 'reader-b', displayName: 'Reader B', avatarPath: null },
    ];
    state.requests = [];
    state.friendships = [];
    state.notifications = [];
    state.nextRequestId = 0;
    state.nextFriendshipId = 0;
    state.lockTails.clear();
    state.releases = new WeakMap();
    state.transactions = [];
    state.conversationCalls = [];
    state.conversationError = null;
    state.makeTransaction = createTransaction;

    vi.mocked(prisma.friendship.findUnique).mockImplementation(async ({ where }) => {
      const pair = where.userLowId_userHighId;
      return (friendshipFor(pair.userLowId, pair.userHighId) ?? null) as never;
    });
    vi.mocked(prisma.friendshipRequest.findFirst).mockImplementation(async ({ where }) =>
      (findRequest(where as RequestWhere) ?? null) as never
    );
    vi.mocked(prisma.friendshipRequest.findUnique).mockImplementation(async ({ where }) =>
      (state.requests.find((request) => request.id === where.id) ?? null) as never
    );
    vi.mocked(prisma.user.findUnique).mockImplementation(async ({ where }) =>
      (state.users.find((user) => user.id === where.id) ?? null) as never
    );
  });

  it('creates a pending request and reports each relationship state', async () => {
    const result = await sendFriendRequest(USER_A, USER_B);

    expect(result.outcome).toBe('PENDING');
    expect(state.requests).toHaveLength(1);
    expect(state.requests[0].status).toBe(RequestStatus.PENDING);
    expect(state.notifications).toEqual([
      {
        recipientId: USER_B,
        actorId: USER_A,
        type: 'FRIEND_REQUEST_RECEIVED',
        friendRequestId: state.requests[0].id,
      },
    ]);
    expect(await getRelationship(USER_A, USER_B)).toEqual({
      relationship: 'OUTGOING_PENDING',
      friendRequestId: state.requests[0].id,
    });
    expect(await getRelationship(USER_B, USER_A)).toEqual({
      relationship: 'INCOMING_PENDING',
      friendRequestId: state.requests[0].id,
    });
    expect(await getRelationship(USER_A, '00000000-0000-4000-8000-000000000003')).toEqual({
      relationship: 'NONE',
    });
  });

  it('accepts only once by the recipient and creates a friendship', async () => {
    await sendFriendRequest(USER_A, USER_B);
    const requestId = state.requests[0].id;

    await expect(acceptFriendRequest(requestId, USER_A)).rejects.toMatchObject({
      statusCode: 404,
    });
    const accepted = await acceptFriendRequest(requestId, USER_B);

    expect(accepted.request.status).toBe(RequestStatus.ACCEPTED);
    expect(accepted.conversationId).toBe('conversation-id');
    expect(state.conversationCalls).toHaveLength(1);
    expect(state.conversationCalls[0].tx).toBe(state.transactions[1]);
    expect(state.conversationCalls[0]).toMatchObject({ userAId: USER_B, userBId: USER_A });
    expect(state.friendships).toHaveLength(1);
    expect(state.notifications).toEqual([
      {
        recipientId: USER_B,
        actorId: USER_A,
        type: 'FRIEND_REQUEST_RECEIVED',
        friendRequestId: requestId,
      },
      {
        recipientId: USER_A,
        actorId: USER_B,
        type: 'FRIEND_REQUEST_ACCEPTED',
        friendRequestId: requestId,
      },
    ]);
    expect(state.notifications.every((notification) => notification.recipientId !== notification.actorId)).toBe(true);
    expect(await getRelationship(USER_A, USER_B)).toEqual({ relationship: 'FRIENDS' });
    await expect(acceptFriendRequest(requestId, USER_B)).rejects.toMatchObject({
      statusCode: 409,
      code: 'NOT_PENDING',
    });
  });

  it('rejects and cancels pending requests with the correct party and permits a later request', async () => {
    await sendFriendRequest(USER_A, USER_B);
    const rejectedId = state.requests[0].id;
    await expect(rejectFriendRequest(rejectedId, USER_A)).rejects.toMatchObject({
      statusCode: 404,
    });
    await rejectFriendRequest(rejectedId, USER_B);
    expect(state.requests[0].status).toBe(RequestStatus.REJECTED);
    expect(state.notifications[1]).toMatchObject({
      recipientId: USER_A,
      actorId: USER_B,
      type: 'FRIEND_REQUEST_REJECTED',
      friendRequestId: rejectedId,
    });
    expect(state.conversationCalls).toHaveLength(0);
    expect(await getRelationship(USER_A, USER_B)).toEqual({ relationship: 'NONE' });

    await sendFriendRequest(USER_A, USER_B);
    const cancelledId = state.requests[1].id;
    const notificationsBeforeCancel = state.notifications.length;
    await expect(cancelFriendRequest(cancelledId, USER_B)).rejects.toMatchObject({
      statusCode: 404,
    });
    await cancelFriendRequest(cancelledId, USER_A);
    expect(state.requests[1].status).toBe(RequestStatus.CANCELLED);
    expect(state.conversationCalls).toHaveLength(0);
    expect(state.notifications).toHaveLength(notificationsBeforeCancel);
    await expect(cancelFriendRequest(cancelledId, USER_A)).rejects.toMatchObject({
      statusCode: 409,
      code: 'NOT_PENDING',
    });

    const resent = await sendFriendRequest(USER_A, USER_B);
    expect(resent.outcome).toBe('PENDING');
    expect(state.requests).toHaveLength(3);
  });

  it('rejects duplicate pending requests and resolves reciprocal sends to one friendship', async () => {
    await sendFriendRequest(USER_A, USER_B);
    await expect(sendFriendRequest(USER_A, USER_B)).rejects.toMatchObject({
      statusCode: 409,
      code: 'DUPLICATE_PENDING',
    });

    state.requests = [];
    state.notifications = [];
    const [first, second] = await Promise.all([
      sendFriendRequest(USER_A, USER_B),
      sendFriendRequest(USER_B, USER_A),
    ]);

    expect([first.outcome, second.outcome].sort()).toEqual(['FRIENDS', 'PENDING']);
    expect(state.requests).toHaveLength(1);
    expect(state.requests[0].status).toBe(RequestStatus.ACCEPTED);
    expect(state.friendships).toHaveLength(1);
    expect(state.friendships[0].userLowId).toBe(USER_A);
    expect(state.friendships[0].userHighId).toBe(USER_B);
    expect(await getRelationship(USER_A, USER_B)).toEqual({ relationship: 'FRIENDS' });
    expect(state.notifications.map((notification) => notification.type).sort()).toEqual([
      'FRIEND_REQUEST_ACCEPTED',
      'FRIEND_REQUEST_RECEIVED',
    ]);
    const [requestNotification] = state.notifications.filter(
      (notification) => notification.type === 'FRIEND_REQUEST_RECEIVED'
    );
    const acceptedNotification = state.notifications.find(
      (notification) => notification.type === 'FRIEND_REQUEST_ACCEPTED'
    );
    expect(requestNotification).toMatchObject({
      recipientId: state.requests[0].recipientId,
      actorId: state.requests[0].senderId,
      friendRequestId: state.requests[0].id,
    });
    expect(acceptedNotification).toMatchObject({
      recipientId: state.requests[0].senderId,
      actorId: state.requests[0].recipientId,
      friendRequestId: state.requests[0].id,
    });
    expect(state.notifications.every((notification) => notification.recipientId !== notification.actorId)).toBe(true);
  });

  it('does not count rejected history as a relationship or allow self-requests', async () => {
    await sendFriendRequest(USER_A, USER_B);
    await rejectFriendRequest(state.requests[0].id, USER_B);

    expect(await getRelationship(USER_A, USER_B)).toEqual({ relationship: 'NONE' });
    await expect(sendFriendRequest(USER_A, USER_A)).rejects.toBeInstanceOf(ApiError);
  });

  it('rolls back friendship acceptance when conversation creation fails', async () => {
    await sendFriendRequest(USER_A, USER_B);
    state.conversationError = new Error('conversation creation failed');

    await expect(acceptFriendRequest(state.requests[0].id, USER_B)).rejects.toThrow(
      'conversation creation failed'
    );

    expect(state.requests[0].status).toBe(RequestStatus.PENDING);
    expect(state.friendships).toHaveLength(0);
    expect(state.notifications).toHaveLength(1);
    expect(state.conversationCalls).toHaveLength(1);
  });
});
