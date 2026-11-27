import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Availability, ListingMethod, NotificationType, RequestMethod, RequestStatus } from '@prisma/client';

interface TestBookRequest {
  id: string;
  listingId: string;
  ownerId: string;
  requesterId: string;
  requestedMethod: RequestMethod;
  status: RequestStatus;
  respondedAt: Date | null;
  listing: { images: never[] };
  requester: { id: string; username: string; displayName: string; avatarPath: null };
  owner: { id: string; username: string; displayName: string; avatarPath: null };
}

interface NotificationCall {
  recipientId: string;
  actorId: string;
  type: NotificationType;
  bookRequestId: string;
}

const state = vi.hoisted(() => ({
  request: null as TestBookRequest | null,
  notificationCalls: [] as NotificationCall[],
}));

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    listing: { findUnique: vi.fn() },
    bookRequest: { findFirst: vi.fn() },
  },
}));
vi.mock('../src/lib/tx.js', () => ({
  withTransaction: async (callback: (tx: object, context: object) => Promise<unknown>) => {
    const tx = {
      bookRequest: {
        create: async () => {
          if (!state.request) throw new Error('Request fixture is missing.');
          return state.request;
        },
        findUnique: async () => state.request,
        update: async ({ data }: { data: { status: RequestStatus; respondedAt: Date } }) => {
          if (!state.request) throw new Error('Request fixture is missing.');
          state.request.status = data.status;
          state.request.respondedAt = data.respondedAt;
          return state.request;
        },
      },
    };
    return callback(tx, { afterCommit: vi.fn() });
  },
  lockRow: vi.fn(),
}));
vi.mock('../src/policies/block.policy.js', () => ({
  isBlockedBetween: vi.fn(async () => false),
}));
vi.mock('../src/services/notification.service.js', () => ({
  notify: vi.fn(async (_tx: unknown, _context: unknown, notification: NotificationCall) => {
    state.notificationCalls.push(notification);
  }),
}));
vi.mock('../src/services/conversation.service.js', () => ({
  getOrCreatePrivateConversationInTransaction: vi.fn(async () => ({ id: 'conversation-id' })),
  withPrivateConversationConflictRetry: (operation: () => Promise<unknown>) => operation(),
}));
vi.mock('../src/serializers/request.serializer.js', () => ({
  serializeBookRequest: (request: unknown) => request,
}));

import { prisma } from '../src/lib/prisma.js';
import {
  acceptBookRequest,
  cancelBookRequest,
  createBookRequest,
  rejectBookRequest,
} from '../src/services/request.service.js';

const OWNER_ID = '00000000-0000-4000-8000-000000000001';
const REQUESTER_ID = '00000000-0000-4000-8000-000000000002';
const BOOK_REQUEST_ID = '00000000-0000-4000-8000-000000000003';
const LISTING_ID = '00000000-0000-4000-8000-000000000004';
const requester = {
  id: REQUESTER_ID,
  username: 'requester',
  displayName: 'Requester',
  avatarPath: null,
};
const owner = {
  id: OWNER_ID,
  username: 'owner',
  displayName: 'Owner',
  avatarPath: null,
};

function requestFixture(status = RequestStatus.PENDING): TestBookRequest {
  return {
    id: BOOK_REQUEST_ID,
    listingId: LISTING_ID,
    ownerId: OWNER_ID,
    requesterId: REQUESTER_ID,
    requestedMethod: RequestMethod.BORROW,
    status,
    respondedAt: null,
    listing: { images: [] },
    requester,
    owner,
  };
}

describe('book request event notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.request = requestFixture();
    state.notificationCalls = [];
    vi.mocked(prisma.listing.findUnique).mockResolvedValue({
      id: LISTING_ID,
      ownerId: OWNER_ID,
      availability: Availability.AVAILABLE,
      deletedAt: null,
      hiddenAt: null,
      methods: [{ method: ListingMethod.BORROW }],
      owner: { id: OWNER_ID, status: 'ACTIVE' },
    } as never);
    vi.mocked(prisma.bookRequest.findFirst).mockResolvedValue(null);
  });

  it('notifies only the owner when a request is received', async () => {
    await createBookRequest(REQUESTER_ID, LISTING_ID, RequestMethod.BORROW);

    expect(state.notificationCalls).toEqual([
      {
        recipientId: OWNER_ID,
        type: NotificationType.BOOK_REQUEST_RECEIVED,
        actorId: REQUESTER_ID,
        bookRequestId: BOOK_REQUEST_ID,
      },
    ]);
  });

  it.each([
    {
      name: 'accepted',
      operation: acceptBookRequest,
      status: RequestStatus.ACCEPTED,
      type: NotificationType.BOOK_REQUEST_ACCEPTED,
      recipientId: REQUESTER_ID,
      actorId: OWNER_ID,
    },
    {
      name: 'rejected',
      operation: rejectBookRequest,
      status: RequestStatus.REJECTED,
      type: NotificationType.BOOK_REQUEST_REJECTED,
      recipientId: REQUESTER_ID,
      actorId: OWNER_ID,
    },
    {
      name: 'cancelled',
      operation: cancelBookRequest,
      status: RequestStatus.CANCELLED,
      type: NotificationType.BOOK_REQUEST_CANCELLED,
      recipientId: OWNER_ID,
      actorId: REQUESTER_ID,
    },
  ])('notifies the other party when the request is $name', async ({
    operation,
    status,
    type,
    recipientId,
    actorId,
  }) => {
    await operation(BOOK_REQUEST_ID, actorId);

    expect(state.request.status).toBe(status);
    expect(state.notificationCalls).toEqual([
      { recipientId, type, actorId, bookRequestId: BOOK_REQUEST_ID },
    ]);
    expect(recipientId).not.toBe(actorId);
  });
});
