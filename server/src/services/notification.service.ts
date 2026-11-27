import { NotificationType, Prisma, UserStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { lockRow, TxContext } from '../lib/tx.js';
import { emitNewNotification } from '../realtime/emit.js';
import { NotificationDTO, serializeNotification } from '../serializers/notification.serializer.js';
import { decodeCursor, encodeCursor } from '../lib/cursor.js';
import { ApiError } from '../lib/errors.js';

const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 50;
const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

const actorInclude = {
  actor: { select: { id: true, username: true, displayName: true, avatarPath: true } },
} satisfies Prisma.NotificationInclude;

type NotificationWithActor = Prisma.NotificationGetPayload<{
  include: typeof actorInclude;
}>;

export interface NotifyInput {
  recipientId: string;
  type: NotificationType;
  actorId?: string;
  bookRequestId?: string;
  friendRequestId?: string;
  clubId?: string;
  clubInvitationId?: string;
  clubJoinRequestId?: string;
  conversationId?: string;
}

function getEventResource(
  input: NotifyInput
): { table: string; id: string; field: keyof Pick<
  Prisma.NotificationWhereInput,
  'bookRequestId' | 'friendRequestId' | 'clubInvitationId' | 'clubJoinRequestId' | 'conversationId'
> } {
  switch (input.type) {
    case NotificationType.BOOK_REQUEST_RECEIVED:
    case NotificationType.BOOK_REQUEST_ACCEPTED:
    case NotificationType.BOOK_REQUEST_REJECTED:
    case NotificationType.BOOK_REQUEST_CANCELLED:
      if (input.bookRequestId) {
        return { table: 'BookRequest', id: input.bookRequestId, field: 'bookRequestId' };
      }
      break;
    case NotificationType.FRIEND_REQUEST_RECEIVED:
    case NotificationType.FRIEND_REQUEST_ACCEPTED:
    case NotificationType.FRIEND_REQUEST_REJECTED:
      if (input.friendRequestId) {
        return { table: 'FriendshipRequest', id: input.friendRequestId, field: 'friendRequestId' };
      }
      break;
    case NotificationType.CLUB_INVITATION_RECEIVED:
    case NotificationType.CLUB_INVITATION_ACCEPTED:
    case NotificationType.CLUB_INVITATION_DECLINED:
      if (input.clubInvitationId) {
        return { table: 'ClubInvitation', id: input.clubInvitationId, field: 'clubInvitationId' };
      }
      break;
    case NotificationType.CLUB_JOIN_REQUEST_RECEIVED:
    case NotificationType.CLUB_JOIN_REQUEST_APPROVED:
    case NotificationType.CLUB_JOIN_REQUEST_REJECTED:
    case NotificationType.CLUB_JOIN_REQUEST_CANCELLED:
      if (input.clubJoinRequestId) {
        return { table: 'ClubJoinRequest', id: input.clubJoinRequestId, field: 'clubJoinRequestId' };
      }
      break;
    case NotificationType.MESSAGE:
      if (input.conversationId) {
        return { table: 'Conversation', id: input.conversationId, field: 'conversationId' };
      }
      break;
  }

  throw new ApiError(400, 'INVALID_NOTIFICATION', 'Notification is missing its event reference.');
}

export async function notify(
  tx: Prisma.TransactionClient,
  ctx: TxContext,
  input: NotifyInput
): Promise<void> {
  if (input.actorId && input.actorId === input.recipientId) {
    return;
  }

  if (!UUID_PATTERN.test(input.recipientId) || (input.actorId && !UUID_PATTERN.test(input.actorId))) {
    throw new ApiError(400, 'INVALID_NOTIFICATION', 'Notification participants must be valid user IDs.');
  }

  const recipient = await tx.user.findUnique({
    where: { id: input.recipientId },
    select: { status: true },
  });
  if (!recipient || recipient.status !== UserStatus.ACTIVE) return;

  const resource = getEventResource(input);
  if (!UUID_PATTERN.test(resource.id)) {
    throw new ApiError(400, 'INVALID_NOTIFICATION', 'Notification event reference is invalid.');
  }

  // Serialize retries for the same event before checking whether it already notified.
  await lockRow(tx, resource.table, resource.id);

  const existing = await tx.notification.findFirst({
    where: {
      recipientId: input.recipientId,
      type: input.type,
      [resource.field]: resource.id,
      ...(input.type === NotificationType.MESSAGE && { readAt: null }),
    },
    select: { id: true },
  });
  if (existing) return;

  const notificationRow: NotificationWithActor = await tx.notification.create({
    data: {
      recipientId: input.recipientId,
      type: input.type,
      actorId: input.actorId,
      bookRequestId: input.bookRequestId,
      friendRequestId: input.friendRequestId,
      clubId: input.clubId,
      clubInvitationId: input.clubInvitationId,
      clubJoinRequestId: input.clubJoinRequestId,
      conversationId: input.conversationId,
    },
    include: actorInclude,
  });

  ctx.afterCommit(() => {
    emitNewNotification(input.recipientId, serializeNotification(notificationRow));
  });
}

function decodeNotificationCursor(cursor?: string): ReturnType<typeof decodeCursor> {
  if (cursor === undefined) return null;
  const decoded = decodeCursor(cursor);
  if (!decoded || !UUID_PATTERN.test(decoded.id)) {
    throw new ApiError(400, 'INVALID_CURSOR', 'The notification cursor is invalid.');
  }
  return decoded;
}

export async function listNotifications(
  userId: string,
  unreadOnly = false,
  limit = DEFAULT_PAGE_SIZE,
  cursor?: string
): Promise<{ items: NotificationDTO[]; nextCursor: string | null }> {
  if (typeof unreadOnly !== 'boolean') {
    throw new ApiError(400, 'VALIDATION_ERROR', 'unreadOnly must be a boolean.');
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
    throw new ApiError(400, 'INVALID_PAGINATION', 'Notification page size must be an integer from 1 to 50.');
  }
  if (cursor !== undefined && (cursor.length === 0 || cursor.length > 256)) {
    throw new ApiError(400, 'INVALID_CURSOR', 'The notification cursor is invalid.');
  }

  const decoded = decodeNotificationCursor(cursor);

  const where: Prisma.NotificationWhereInput = {
    recipientId: userId,
    ...(unreadOnly && { readAt: null }),
    ...(decoded && {
      OR: [
        { createdAt: { lt: decoded.createdAt } },
        { createdAt: decoded.createdAt, id: { lt: decoded.id } },
      ],
    }),
  };

  const rows = await prisma.notification.findMany({
    where,
    take: limit + 1,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: actorInclude,
  });

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const lastItem = items[items.length - 1];
  const nextCursor = hasMore && lastItem ? encodeCursor(lastItem.createdAt, lastItem.id) : null;

  return {
    items: items.map(serializeNotification),
    nextCursor,
  };
}

export async function getUnreadNotificationCount(userId: string): Promise<number> {
  return await prisma.notification.count({
    where: {
      recipientId: userId,
      readAt: null,
    },
  });
}

export async function markNotificationRead(userId: string, notificationId: string): Promise<void> {
  if (!UUID_PATTERN.test(notificationId)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Notification ID must be a UUID.');
  }

  const updated = await prisma.notification.updateMany({
    where: { id: notificationId, recipientId: userId, readAt: null },
    data: { readAt: new Date() },
  });
  if (updated.count > 0) return;

  const existing = await prisma.notification.findFirst({
    where: { id: notificationId, recipientId: userId },
    select: { id: true },
  });
  if (!existing) {
    throw new ApiError(404, 'NOT_FOUND', 'Notification not found.');
  }
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  await prisma.notification.updateMany({
    where: {
      recipientId: userId,
      readAt: null,
    },
    data: { readAt: new Date() },
  });
}
