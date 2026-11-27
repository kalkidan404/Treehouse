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
  FriendshipDTO,
  FriendshipRequestDTO,
  serializeFriendship,
  serializeFriendshipRequest,
} from '../serializers/friendship.serializer.js';
import { NotificationType, Prisma, RequestStatus } from '@prisma/client';

async function lockFriendshipPair(
  tx: Prisma.TransactionClient,
  userAId: string,
  userBId: string
): Promise<void> {
  const [lowId, highId] = userAId < userBId
    ? [userAId, userBId]
    : [userBId, userAId];
  await lockRow(tx, 'User', lowId);
  await lockRow(tx, 'User', highId);
}

export async function getRelationship(
  viewerId: string,
  otherId: string
): Promise<{
  relationship: 'NONE' | 'OUTGOING_PENDING' | 'INCOMING_PENDING' | 'FRIENDS';
  friendRequestId?: string;
}> {
  if (viewerId === otherId) return { relationship: 'NONE' };

  const lowId = viewerId < otherId ? viewerId : otherId;
  const highId = viewerId < otherId ? otherId : viewerId;
  const friendship = await prisma.friendship.findUnique({
    where: { userLowId_userHighId: { userLowId: lowId, userHighId: highId } },
    select: { id: true },
  });
  if (friendship) return { relationship: 'FRIENDS' };

  const outgoingRequest = await prisma.friendshipRequest.findFirst({
    where: {
      senderId: viewerId,
      recipientId: otherId,
      status: RequestStatus.PENDING,
    },
    select: { id: true },
  });
  if (outgoingRequest) {
    return { relationship: 'OUTGOING_PENDING', friendRequestId: outgoingRequest.id };
  }

  const incomingRequest = await prisma.friendshipRequest.findFirst({
    where: {
      senderId: otherId,
      recipientId: viewerId,
      status: RequestStatus.PENDING,
    },
    select: { id: true },
  });
  if (incomingRequest) {
    return { relationship: 'INCOMING_PENDING', friendRequestId: incomingRequest.id };
  }

  return { relationship: 'NONE' };
}

export async function getRelationships(
  viewerId: string,
  otherIds: string[]
): Promise<
  Map<
    string,
    {
      relationship: 'NONE' | 'OUTGOING_PENDING' | 'INCOMING_PENDING' | 'FRIENDS';
      friendRequestId?: string;
    }
  >
> {
  const ids = [...new Set(otherIds.filter((id) => id !== viewerId))];
  if (ids.length === 0) return new Map();

  const [friendships, requests] = await Promise.all([
    prisma.friendship.findMany({
      where: {
        OR: [
          { userLowId: viewerId, userHighId: { in: ids } },
          { userHighId: viewerId, userLowId: { in: ids } },
        ],
      },
      select: { userLowId: true, userHighId: true },
    }),
    prisma.friendshipRequest.findMany({
      where: {
        status: RequestStatus.PENDING,
        OR: [
          { senderId: viewerId, recipientId: { in: ids } },
          { recipientId: viewerId, senderId: { in: ids } },
        ],
      },
      select: { id: true, senderId: true, recipientId: true },
    }),
  ]);

  const friendshipIds = new Set(
    friendships.map((friendship) =>
      friendship.userLowId === viewerId ? friendship.userHighId : friendship.userLowId
    )
  );
  const relationships = new Map<
    string,
    {
      relationship: 'NONE' | 'OUTGOING_PENDING' | 'INCOMING_PENDING' | 'FRIENDS';
      friendRequestId?: string;
    }
  >();

  for (const id of ids) {
    if (friendshipIds.has(id)) {
      relationships.set(id, { relationship: 'FRIENDS' });
      continue;
    }

    const request = requests.find(
      (candidate) =>
        (candidate.senderId === viewerId && candidate.recipientId === id) ||
        (candidate.senderId === id && candidate.recipientId === viewerId)
    );
    relationships.set(
      id,
      request
        ? {
            relationship: request.senderId === viewerId ? 'OUTGOING_PENDING' : 'INCOMING_PENDING',
            friendRequestId: request.id,
          }
        : { relationship: 'NONE' }
    );
  }

  return relationships;
}

export async function sendFriendRequest(
  senderId: string,
  recipientId: string
): Promise<{ outcome: 'FRIENDS' | 'PENDING'; request?: FriendshipRequestDTO; friendship?: FriendshipDTO }> {
  if (senderId === recipientId) {
    throw new ApiError(400, 'SELF_FRIEND', 'You cannot send a friend request to yourself.');
  }

  if (await isBlockedBetween(senderId, recipientId)) {
    throw new ApiError(403, 'BLOCKED', 'Cannot friend request a blocked user.');
  }

  const lowId = senderId < recipientId ? senderId : recipientId;
  const highId = senderId < recipientId ? recipientId : senderId;

  const sendOrResolve = () =>
    withTransaction(async (tx, ctx) => {
      await lockFriendshipPair(tx, senderId, recipientId);

      const recipient = await tx.user.findUnique({
        where: { id: recipientId },
        select: { id: true, status: true },
      });
      if (!recipient || recipient.status !== 'ACTIVE') {
        throw new ApiError(404, 'NOT_FOUND', 'Reader not found.');
      }

      const existingFriendship = await tx.friendship.findUnique({
        where: { userLowId_userHighId: { userLowId: lowId, userHighId: highId } },
      });
      if (existingFriendship) {
        throw new ApiError(409, 'ALREADY_FRIENDS', 'You are already friends with this reader.');
      }

      const pendingRequest = await tx.friendshipRequest.findFirst({
        where: {
          status: RequestStatus.PENDING,
          OR: [
            { senderId, recipientId },
            { senderId: recipientId, recipientId: senderId },
          ],
        },
        orderBy: { createdAt: 'asc' },
      });

      if (pendingRequest?.senderId === senderId) {
        throw new ApiError(409, 'DUPLICATE_PENDING', 'A friend request is already pending.');
      }

      if (pendingRequest) {
        await lockRow(tx, 'FriendshipRequest', pendingRequest.id);
        const reciprocal = await tx.friendshipRequest.findUnique({
          where: { id: pendingRequest.id },
          include: {
            sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
            recipient: { select: { id: true, username: true, displayName: true, avatarPath: true } },
          },
        });

        if (reciprocal?.status === RequestStatus.PENDING) {
          const updatedRequest = await tx.friendshipRequest.update({
            where: { id: reciprocal.id },
            data: { status: RequestStatus.ACCEPTED, respondedAt: new Date() },
            include: {
              sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
              recipient: { select: { id: true, username: true, displayName: true, avatarPath: true } },
            },
          });
          const friendship = await tx.friendship.upsert({
            where: { userLowId_userHighId: { userLowId: lowId, userHighId: highId } },
            create: { userLowId: lowId, userHighId: highId },
            update: {},
            include: {
              userLow: { select: { id: true, username: true, displayName: true, avatarPath: true } },
              userHigh: { select: { id: true, username: true, displayName: true, avatarPath: true } },
            },
          });
          await notify(tx, ctx, {
            recipientId: reciprocal.senderId,
            type: NotificationType.FRIEND_REQUEST_ACCEPTED,
            actorId: senderId,
            friendRequestId: reciprocal.id,
          });
          await getOrCreatePrivateConversationInTransaction(
            tx,
            ctx,
            senderId,
            recipientId
          );
          return { outcome: 'FRIENDS' as const, friendship };
        }
      }

      const request = await tx.friendshipRequest.create({
        data: {
          senderId,
          recipientId,
          status: RequestStatus.PENDING,
        },
        include: {
          sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
          recipient: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        },
      });
      await notify(tx, ctx, {
        recipientId,
        type: NotificationType.FRIEND_REQUEST_RECEIVED,
        actorId: senderId,
        friendRequestId: request.id,
      });
      return { outcome: 'PENDING' as const, request };
    });

  let result: Awaited<ReturnType<typeof sendOrResolve>>;
  try {
    result = await sendOrResolve();
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      (error.code !== 'DUPLICATE_PENDING' &&
        error.code !== 'CONFLICT' &&
        error.code !== 'CONVERSATION_EXISTS')
    ) {
      throw error;
    }
    result = await sendOrResolve();
  }

  if (result.outcome === 'FRIENDS') {
    return {
      outcome: 'FRIENDS',
      friendship: serializeFriendship(result.friendship, senderId),
    };
  }

  return {
    outcome: 'PENDING',
    request: serializeFriendshipRequest(result.request),
  };
}

export async function listFriendRequests(
  userId: string,
  direction: 'incoming' | 'outgoing' = 'incoming',
  status?: RequestStatus
): Promise<FriendshipRequestDTO[]> {
  const requests = await prisma.friendshipRequest.findMany({
    where: {
      ...(direction === 'incoming' ? { recipientId: userId } : { senderId: userId }),
      ...(status && { status }),
    },
    include: {
      sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      recipient: { select: { id: true, username: true, displayName: true, avatarPath: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return requests.map(serializeFriendshipRequest);
}

export async function acceptFriendRequest(
  requestId: string,
  recipientId: string
): Promise<{ request: FriendshipRequestDTO; conversationId: string }> {
  const participants = await prisma.friendshipRequest.findUnique({
    where: { id: requestId },
    select: { senderId: true, recipientId: true },
  });
  if (!participants || participants.recipientId !== recipientId) {
    throw new ApiError(404, 'NOT_FOUND', 'Friend request not found.');
  }

  const accepted = await withPrivateConversationConflictRetry(() =>
    withTransaction(async (tx, ctx) => {
      await lockFriendshipPair(tx, participants.senderId, participants.recipientId);
      await lockRow(tx, 'FriendshipRequest', requestId);

      const req = await tx.friendshipRequest.findUnique({
        where: { id: requestId },
        include: {
          sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
          recipient: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        },
      });

      if (!req || req.recipientId !== recipientId) {
        throw new ApiError(404, 'NOT_FOUND', 'Friend request not found.');
      }

      if (req.status !== RequestStatus.PENDING) {
        throw new ApiError(409, 'NOT_PENDING', 'Request is no longer pending.');
      }

      const lowId = req.senderId < recipientId ? req.senderId : recipientId;
      const highId = req.senderId < recipientId ? recipientId : req.senderId;

      const updated = await tx.friendshipRequest.update({
        where: { id: requestId },
        data: { status: RequestStatus.ACCEPTED, respondedAt: new Date() },
        include: {
          sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
          recipient: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        },
      });

      await tx.friendship.upsert({
        where: { userLowId_userHighId: { userLowId: lowId, userHighId: highId } },
        create: { userLowId: lowId, userHighId: highId },
        update: {},
      });

      const conversation = await getOrCreatePrivateConversationInTransaction(
        tx,
        ctx,
        recipientId,
        req.senderId
      );

      await notify(tx, ctx, {
        recipientId: req.senderId,
        type: NotificationType.FRIEND_REQUEST_ACCEPTED,
        actorId: recipientId,
        friendRequestId: req.id,
      });

      return { request: updated, conversationId: conversation.id };
    })
  );

  return {
    request: serializeFriendshipRequest(accepted.request),
    conversationId: accepted.conversationId,
  };
}

export async function rejectFriendRequest(
  requestId: string,
  recipientId: string
): Promise<FriendshipRequestDTO> {
  const request = await withTransaction(async (tx, ctx) => {
    await lockRow(tx, 'FriendshipRequest', requestId);

    const req = await tx.friendshipRequest.findUnique({
      where: { id: requestId },
      include: {
        sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        recipient: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });

    if (!req || req.recipientId !== recipientId) {
      throw new ApiError(404, 'NOT_FOUND', 'Friend request not found.');
    }

    if (req.status !== RequestStatus.PENDING) {
      throw new ApiError(409, 'NOT_PENDING', 'Request is no longer pending.');
    }

    const updated = await tx.friendshipRequest.update({
      where: { id: requestId },
      data: { status: RequestStatus.REJECTED, respondedAt: new Date() },
      include: {
        sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        recipient: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });

    await notify(tx, ctx, {
      recipientId: req.senderId,
      type: NotificationType.FRIEND_REQUEST_REJECTED,
      actorId: recipientId,
      friendRequestId: req.id,
    });

    return updated;
  });

  return serializeFriendshipRequest(request);
}

export async function cancelFriendRequest(
  requestId: string,
  senderId: string
): Promise<FriendshipRequestDTO> {
  const request = await withTransaction(async (tx) => {
    await lockRow(tx, 'FriendshipRequest', requestId);

    const req = await tx.friendshipRequest.findUnique({
      where: { id: requestId },
      include: {
        sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        recipient: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });

    if (!req || req.senderId !== senderId) {
      throw new ApiError(404, 'NOT_FOUND', 'Friend request not found.');
    }

    if (req.status !== RequestStatus.PENDING) {
      throw new ApiError(409, 'NOT_PENDING', 'Request is no longer pending.');
    }

    return await tx.friendshipRequest.update({
      where: { id: requestId },
      data: { status: RequestStatus.CANCELLED, respondedAt: new Date() },
      include: {
        sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        recipient: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });
  });

  return serializeFriendshipRequest(request);
}

export async function listFriends(userId: string): Promise<FriendshipDTO[]> {
  const friendships = await prisma.friendship.findMany({
    where: {
      OR: [{ userLowId: userId }, { userHighId: userId }],
    },
    include: {
      userLow: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      userHigh: { select: { id: true, username: true, displayName: true, avatarPath: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return friendships.map((f) => serializeFriendship(f, userId));
}
