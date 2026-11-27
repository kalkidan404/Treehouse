import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequestStatus } from '@prisma/client';

interface TestUser {
  id: string;
  username: string;
  displayName: string;
  avatarPath: null;
}

const state = vi.hoisted(() => ({
  bookRequest: null as null | {
    id: string;
    ownerId: string;
    requesterId: string;
    status: RequestStatus;
    listing: { images: unknown[] };
    owner: TestUser;
    requester: TestUser;
  },
  friendRequest: null as null | {
    id: string;
    senderId: string;
    recipientId: string;
    status: RequestStatus;
    sender: TestUser;
    recipient: TestUser;
  },
  conversations: new Map<string, string>(),
  conversationCreates: 0,
}));

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    friendshipRequest: {
      findUnique: async () => state.friendRequest,
    },
  },
}));
vi.mock('../src/lib/tx.js', () => ({
  withTransaction: async (callback: (tx: object, context: object) => Promise<unknown>) => {
    const tx = {
      bookRequest: {
        findUnique: async () => state.bookRequest,
        update: async ({ data }: { data: { status: RequestStatus } }) => {
          state.bookRequest.status = data.status;
          return state.bookRequest;
        },
      },
      friendshipRequest: {
        findUnique: async () => state.friendRequest,
        update: async ({ data }: { data: { status: RequestStatus } }) => {
          state.friendRequest.status = data.status;
          return state.friendRequest;
        },
      },
      friendship: { upsert: vi.fn() },
    };
    return callback(tx, { afterCommit: () => undefined });
  },
  lockRow: vi.fn(),
}));
vi.mock('../src/policies/block.policy.js', () => ({
  isBlockedBetween: vi.fn(async () => false),
}));
vi.mock('../src/services/notification.service.js', () => ({ notify: vi.fn() }));
vi.mock('../src/services/conversation.service.js', () => ({
  getOrCreatePrivateConversationInTransaction: async (
    _tx: unknown,
    _context: unknown,
    userAId: string,
    userBId: string
  ) => {
    const pair = [userAId, userBId].sort().join(':');
    let id = state.conversations.get(pair);
    if (!id) {
      id = `conversation-${++state.conversationCreates}`;
      state.conversations.set(pair, id);
    }
    return { id };
  },
  withPrivateConversationConflictRetry: (operation: () => Promise<unknown>) => operation(),
}));
vi.mock('../src/serializers/request.serializer.js', () => ({
  serializeBookRequest: (request: unknown) => request,
}));
vi.mock('../src/serializers/friendship.serializer.js', () => ({
  serializeFriendshipRequest: (request: unknown) => request,
}));

import { acceptBookRequest } from '../src/services/request.service.js';
import { acceptFriendRequest } from '../src/services/friendship.service.js';

const OWNER_ID = '00000000-0000-4000-8000-000000000001';
const REQUESTER_ID = '00000000-0000-4000-8000-000000000002';
const BOOK_REQUEST_ID = '00000000-0000-4000-8000-000000000003';
const FRIEND_REQUEST_ID = '00000000-0000-4000-8000-000000000004';
const owner = { id: OWNER_ID, username: 'owner', displayName: 'Owner', avatarPath: null };
const requester = {
  id: REQUESTER_ID,
  username: 'requester',
  displayName: 'Requester',
  avatarPath: null,
};

describe('accepted relationships share a private conversation', () => {
  beforeEach(() => {
    state.bookRequest = {
      id: BOOK_REQUEST_ID,
      ownerId: OWNER_ID,
      requesterId: REQUESTER_ID,
      status: RequestStatus.PENDING,
      listing: { images: [] },
      owner,
      requester,
    };
    state.friendRequest = {
      id: FRIEND_REQUEST_ID,
      senderId: REQUESTER_ID,
      recipientId: OWNER_ID,
      status: RequestStatus.PENDING,
      sender: requester,
      recipient: owner,
    };
    state.conversations = new Map();
    state.conversationCreates = 0;
  });

  it('reuses the book-request conversation when the friendship is later accepted', async () => {
    const bookAcceptance = await acceptBookRequest(BOOK_REQUEST_ID, OWNER_ID);
    const friendshipAcceptance = await acceptFriendRequest(FRIEND_REQUEST_ID, OWNER_ID);

    expect(bookAcceptance.conversationId).toBe(friendshipAcceptance.conversationId);
    expect(state.conversationCreates).toBe(1);
    expect(state.bookRequest.status).toBe(RequestStatus.ACCEPTED);
    expect(state.friendRequest.status).toBe(RequestStatus.ACCEPTED);
  });
});
