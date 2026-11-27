import { prisma } from '../lib/prisma.js';
import { withTransaction, lockRow } from '../lib/tx.js';
import { ApiError } from '../lib/errors.js';
import { notify } from './notification.service.js';
import {
  getOrCreatePrivateConversationInTransaction,
  withPrivateConversationConflictRetry,
} from './conversation.service.js';
import { isBlockedBetween } from '../policies/block.policy.js';
import {
  BookRequestDTO,
  serializeBookRequest,
} from '../serializers/request.serializer.js';
import {
  Availability,
  ListingMethod,
  NotificationType,
  Prisma,
  RequestMethod,
  RequestStatus,
} from '@prisma/client';
import { decodeCursor, encodeCursor } from '../lib/cursor.js';

export function requestMethodFor(method: ListingMethod): RequestMethod {
  switch (method) {
    case ListingMethod.BORROW:
      return RequestMethod.BORROW;
    case ListingMethod.SWAP:
      return RequestMethod.SWAP;
    case ListingMethod.RENT:
      return RequestMethod.RENT;
    case ListingMethod.SELL:
      return RequestMethod.BUY;
  }
}

export function listingMethodFor(method: RequestMethod): ListingMethod {
  switch (method) {
    case RequestMethod.BORROW:
      return ListingMethod.BORROW;
    case RequestMethod.SWAP:
      return ListingMethod.SWAP;
    case RequestMethod.RENT:
      return ListingMethod.RENT;
    case RequestMethod.BUY:
      return ListingMethod.SELL;
  }
}

export async function createBookRequest(
  requesterId: string,
  listingId: string,
  requestedMethod: RequestMethod,
  note?: string | null
): Promise<BookRequestDTO> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: {
      methods: true,
      owner: { select: { id: true, status: true } },
    },
  });

  if (!listing || listing.deletedAt || listing.hiddenAt || listing.owner.status !== 'ACTIVE') {
    throw new ApiError(404, 'NOT_FOUND', 'Listing not found.');
  }

  if (listing.ownerId === requesterId) {
    throw new ApiError(403, 'OWN_LISTING', 'You cannot request your own listing.');
  }

  if (listing.availability !== Availability.AVAILABLE) {
    throw new ApiError(409, 'LISTING_UNAVAILABLE', 'This book is currently unavailable.');
  }

  // Verify offered method
  const requiredOffering = listingMethodFor(requestedMethod);
  const offersMethod = listing.methods.some((m) => m.method === requiredOffering);
  if (!offersMethod) {
    throw new ApiError(400, 'METHOD_NOT_OFFERED', 'The selected sharing option is not offered on this listing.');
  }

  // Block check
  if (await isBlockedBetween(requesterId, listing.ownerId)) {
    throw new ApiError(403, 'BLOCKED', 'You cannot interact with this member.');
  }

  // Pending request check
  const existingPending = await prisma.bookRequest.findFirst({
    where: {
      listingId,
      requesterId,
      status: RequestStatus.PENDING,
    },
  });

  if (existingPending) {
    throw new ApiError(409, 'DUPLICATE_PENDING', 'You already have a pending request for this book.');
  }

  const request = await withTransaction(async (tx, ctx) => {
    const created = await tx.bookRequest.create({
      data: {
        listingId,
        requesterId,
        ownerId: listing.ownerId,
        requestedMethod,
        note: note ? note.trim() : null,
        status: RequestStatus.PENDING,
      },
      include: {
        listing: {
          include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } },
        },
        requester: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        owner: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });

    await notify(tx, ctx, {
      recipientId: listing.ownerId,
      type: NotificationType.BOOK_REQUEST_RECEIVED,
      actorId: requesterId,
      bookRequestId: created.id,
    });

    return created;
  });

  return serializeBookRequest(request);
}

export async function listRequests(
  userId: string,
  direction: 'incoming' | 'outgoing' = 'incoming',
  status?: RequestStatus,
  listingId?: string,
  cursor?: string,
  limit = 24
): Promise<{ items: BookRequestDTO[]; nextCursor: string | null }> {
  const decoded = decodeCursor(cursor);

  const where: Prisma.BookRequestWhereInput = {
    ...(direction === 'incoming' ? { ownerId: userId } : { requesterId: userId }),
    ...(status && { status }),
    ...(listingId && { listingId }),
    ...(decoded && {
      OR: [
        { createdAt: { lt: decoded.createdAt } },
        { createdAt: decoded.createdAt, id: { lt: decoded.id } },
      ],
    }),
  };

  const requests = await prisma.bookRequest.findMany({
    where,
    take: limit + 1,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: {
      listing: {
        include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } },
      },
      requester: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      owner: { select: { id: true, username: true, displayName: true, avatarPath: true } },
    },
  });

  const hasMore = requests.length > limit;
  const items = hasMore ? requests.slice(0, limit) : requests;
  const lastItem = items[items.length - 1];
  const nextCursor = hasMore && lastItem ? encodeCursor(lastItem.createdAt, lastItem.id) : null;

  return {
    items: items.map(serializeBookRequest),
    nextCursor,
  };
}

export async function getBookRequest(requestId: string, userId: string): Promise<BookRequestDTO> {
  const request = await prisma.bookRequest.findUnique({
    where: { id: requestId },
    include: {
      listing: {
        include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } },
      },
      requester: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      owner: { select: { id: true, username: true, displayName: true, avatarPath: true } },
    },
  });

  if (!request || (request.ownerId !== userId && request.requesterId !== userId)) {
    throw new ApiError(404, 'NOT_FOUND', 'Request not found.');
  }

  return serializeBookRequest(request);
}

export async function cancelBookRequest(requestId: string, requesterId: string): Promise<BookRequestDTO> {
  const request = await withTransaction(async (tx, ctx) => {
    await lockRow(tx, 'BookRequest', requestId);

    const req = await tx.bookRequest.findUnique({
      where: { id: requestId },
      include: {
        listing: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } },
        requester: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        owner: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });

    if (!req || req.requesterId !== requesterId) {
      throw new ApiError(404, 'NOT_FOUND', 'Request not found.');
    }

    if (req.status !== RequestStatus.PENDING) {
      throw new ApiError(409, 'NOT_PENDING', 'Request is no longer pending.');
    }

    const updated = await tx.bookRequest.update({
      where: { id: requestId },
      data: { status: RequestStatus.CANCELLED, respondedAt: new Date() },
      include: {
        listing: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } },
        requester: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        owner: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });

    await notify(tx, ctx, {
      recipientId: req.ownerId,
      type: NotificationType.BOOK_REQUEST_CANCELLED,
      actorId: requesterId,
      bookRequestId: req.id,
    });

    return updated;
  });

  return serializeBookRequest(request);
}

export async function acceptBookRequest(requestId: string, ownerId: string): Promise<{ request: BookRequestDTO; conversationId: string }> {
  const accepted = await withPrivateConversationConflictRetry(() =>
    withTransaction(async (tx, ctx) => {
      await lockRow(tx, 'BookRequest', requestId);

      const req = await tx.bookRequest.findUnique({
        where: { id: requestId },
        include: {
          listing: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } },
          requester: { select: { id: true, username: true, displayName: true, avatarPath: true } },
          owner: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        },
      });

      if (!req || req.ownerId !== ownerId) {
        throw new ApiError(404, 'NOT_FOUND', 'Request not found.');
      }

      if (req.status !== RequestStatus.PENDING) {
        throw new ApiError(409, 'NOT_PENDING', 'Request is no longer pending.');
      }

      if (await isBlockedBetween(ownerId, req.requesterId)) {
        throw new ApiError(403, 'BLOCKED', 'Cannot accept a request from a blocked member.');
      }

      const updated = await tx.bookRequest.update({
        where: { id: requestId },
        data: { status: RequestStatus.ACCEPTED, respondedAt: new Date() },
        include: {
          listing: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } },
          requester: { select: { id: true, username: true, displayName: true, avatarPath: true } },
          owner: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        },
      });

      const conversation = await getOrCreatePrivateConversationInTransaction(
        tx,
        ctx,
        ownerId,
        req.requesterId
      );

      await notify(tx, ctx, {
        recipientId: req.requesterId,
        type: NotificationType.BOOK_REQUEST_ACCEPTED,
        actorId: ownerId,
        bookRequestId: req.id,
      });

      return { request: updated, conversationId: conversation.id };
    })
  );

  return {
    request: serializeBookRequest(accepted.request),
    conversationId: accepted.conversationId,
  };
}

export async function rejectBookRequest(requestId: string, ownerId: string): Promise<BookRequestDTO> {
  const request = await withTransaction(async (tx, ctx) => {
    await lockRow(tx, 'BookRequest', requestId);

    const req = await tx.bookRequest.findUnique({
      where: { id: requestId },
      include: {
        listing: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } },
        requester: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        owner: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });

    if (!req || req.ownerId !== ownerId) {
      throw new ApiError(404, 'NOT_FOUND', 'Request not found.');
    }

    if (req.status !== RequestStatus.PENDING) {
      throw new ApiError(409, 'NOT_PENDING', 'Request is no longer pending.');
    }

    const updated = await tx.bookRequest.update({
      where: { id: requestId },
      data: { status: RequestStatus.REJECTED, respondedAt: new Date() },
      include: {
        listing: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } },
        requester: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        owner: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });

    await notify(tx, ctx, {
      recipientId: req.requesterId,
      type: NotificationType.BOOK_REQUEST_REJECTED,
      actorId: ownerId,
      bookRequestId: req.id,
    });

    return updated;
  });

  return serializeBookRequest(request);
}
