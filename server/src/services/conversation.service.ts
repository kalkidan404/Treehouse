import { prisma } from '../lib/prisma.js';
import { withTransaction } from '../lib/tx.js';
import type { TxContext } from '../lib/tx.js';
import { ApiError } from '../lib/errors.js';
import { ConversationType, NotificationType, Prisma } from '@prisma/client';
import { isEligibleForPrivateConversation } from '../policies/conversation.policy.js';
import { isBlockedBetween } from '../policies/block.policy.js';
import { notify } from './notification.service.js';
import { emitNewMessage } from '../realtime/emit.js';
import { joinUserToConversation } from '../realtime/rooms.js';
import {
  ConversationSummaryDTO,
  serializeConversationSummary,
} from '../serializers/conversation.serializer.js';
import { MessageDTO, serializeMessage } from '../serializers/message.serializer.js';
import { decodeCursor, encodeCursor } from '../lib/cursor.js';
import { storage } from '../lib/storage.js';
import { env } from '../config/env.js';

const privateConversationInclude = {
  members: { include: { user: true } },
  messages: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    include: { sender: true },
  },
} satisfies Prisma.ConversationInclude;

const privateConversationIdSelect = {
  id: true,
  type: true,
  members: { select: { userId: true, leftAt: true } },
} satisfies Prisma.ConversationSelect;

type PrivateConversation = Prisma.ConversationGetPayload<{
  include: typeof privateConversationInclude;
}>;

export interface GetOrCreatePrivateConversationOptions {
  /**
   * Trusted internal callers that already verified non-blocked state and
   * recorded an accepted request or friendship in the same transaction may
   * skip redundant eligibility queries.
   */
  skipEligibilityCheck?: boolean;
  /**
   * Return only `{ id }` without loading member profiles or the latest message.
   */
  idOnly?: boolean;
}

const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const DEFAULT_MESSAGE_PAGE_SIZE = 24;
const MAX_MESSAGE_PAGE_SIZE = 50;
const MAX_MESSAGE_LENGTH = 2000;

function unreadMessageWhere(
  conversationId: string,
  userId: string,
  lastReadAt: Date | null
): Prisma.MessageWhereInput {
  return {
    conversationId,
    ...(lastReadAt && { createdAt: { gt: lastReadAt } }),
    OR: [{ senderId: null }, { senderId: { not: userId } }],
  };
}

function canonicalPair(userAId: string, userBId: string) {
  if (!UUID_PATTERN.test(userAId) || !UUID_PATTERN.test(userBId)) {
    throw new ApiError(400, 'INVALID_USER_ID', 'Conversation participants must be valid user IDs.');
  }

  const firstUserId = userAId.toLowerCase();
  const secondUserId = userBId.toLowerCase();
  if (firstUserId === secondUserId) {
    throw new ApiError(400, 'SELF_CONVERSATION', 'Cannot converse with yourself.');
  }

  const lowId = firstUserId < secondUserId ? firstUserId : secondUserId;
  const highId = firstUserId < secondUserId ? secondUserId : firstUserId;
  return { firstUserId, secondUserId, lowId, highId, pairKey: `${lowId}:${highId}` };
}

function assertPrivateConversationPair(
  conversation: { type: ConversationType; members: Array<{ userId: string }> },
  userAId: string,
  userBId: string
): void {
  const memberIds = conversation.members.map((member) => member.userId);
  if (
    conversation.type !== ConversationType.PRIVATE ||
    memberIds.length !== 2 ||
    new Set(memberIds).size !== 2 ||
    !memberIds.includes(userAId) ||
    !memberIds.includes(userBId)
  ) {
    throw new ApiError(
      500,
      'CONVERSATION_INTEGRITY_ERROR',
      'Private conversation membership is invalid.'
    );
  }
}

export async function getOrCreatePrivateConversationInTransaction(
  tx: Prisma.TransactionClient,
  ctx: TxContext,
  userAId: string,
  userBId: string,
  options: GetOrCreatePrivateConversationOptions & { idOnly: true }
): Promise<{ id: string }>;
export async function getOrCreatePrivateConversationInTransaction(
  tx: Prisma.TransactionClient,
  ctx: TxContext,
  userAId: string,
  userBId: string,
  options?: GetOrCreatePrivateConversationOptions
): Promise<ConversationSummaryDTO>;
export async function getOrCreatePrivateConversationInTransaction(
  tx: Prisma.TransactionClient,
  ctx: TxContext,
  userAId: string,
  userBId: string,
  options?: GetOrCreatePrivateConversationOptions
): Promise<ConversationSummaryDTO | { id: string }> {
  const { firstUserId, secondUserId, lowId, highId, pairKey } = canonicalPair(userAId, userBId);

  if (!options?.skipEligibilityCheck) {
    const eligible = await isEligibleForPrivateConversation(firstUserId, secondUserId, tx);
    if (!eligible) {
      if (await isBlockedBetween(firstUserId, secondUserId, tx)) {
        throw new ApiError(403, 'BLOCKED', 'Messaging is unavailable between blocked users.');
      }
      throw new ApiError(
        403,
        'NOT_ELIGIBLE',
        'Messaging unlocks only after a book request or friendship is accepted.'
      );
    }
  }

  let conversation:
    | PrivateConversation
    | Prisma.ConversationGetPayload<{ select: typeof privateConversationIdSelect }>
    | null = options?.idOnly
    ? await tx.conversation.findUnique({
        where: { pairKey },
        select: privateConversationIdSelect,
      })
    : await tx.conversation.findUnique({
        where: { pairKey },
        include: privateConversationInclude,
      });

  if (conversation) {
    assertPrivateConversationPair(conversation, firstUserId, secondUserId);
    for (const uid of [firstUserId, secondUserId]) {
      const member = conversation.members.find((item) => item.userId === uid);
      if (member?.leftAt) {
        await tx.conversationMember.update({
          where: { conversationId_userId: { conversationId: conversation.id, userId: uid } },
          data: { leftAt: null },
        });
      }
    }
  } else {
    conversation = options?.idOnly
      ? await tx.conversation.create({
          data: {
            type: ConversationType.PRIVATE,
            pairKey,
            members: {
              create: [{ userId: lowId }, { userId: highId }],
            },
          },
          select: privateConversationIdSelect,
        })
      : await tx.conversation.create({
          data: {
            type: ConversationType.PRIVATE,
            pairKey,
            members: {
              create: [{ userId: lowId }, { userId: highId }],
            },
          },
          include: privateConversationInclude,
        });
    assertPrivateConversationPair(conversation, firstUserId, secondUserId);
  }

  const conversationId = conversation.id;
  ctx.afterCommit(() => {
    joinUserToConversation(firstUserId, conversationId);
    joinUserToConversation(secondUserId, conversationId);
  });

  if (options?.idOnly) {
    return { id: conversationId };
  }

  return serializeConversationSummary(conversation as PrivateConversation, firstUserId);
}

export async function withPrivateConversationConflictRetry<T>(
  operation: () => Promise<T>
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'CONVERSATION_EXISTS') {
      throw error;
    }
    return operation();
  }
}

export async function getOrCreatePrivateConversation(
  userAId: string,
  userBId: string
): Promise<ConversationSummaryDTO> {
  const { firstUserId, secondUserId } = canonicalPair(userAId, userBId);
  return withPrivateConversationConflictRetry(() =>
    withTransaction((tx, ctx) =>
      getOrCreatePrivateConversationInTransaction(tx, ctx, firstUserId, secondUserId)
    )
  );
}

export async function listUserConversations(userId: string): Promise<ConversationSummaryDTO[]> {
  const memberships = await prisma.conversationMember.findMany({
    where: {
      userId,
      leftAt: null,
    },
    include: {
      conversation: {
        include: {
          club: true,
          members: {
            where: { leftAt: null },
            include: { user: true },
          },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { sender: true },
          },
        },
      },
    },
    orderBy: { joinedAt: 'desc' },
  });

  const summaries: ConversationSummaryDTO[] = [];

  for (const m of memberships) {
    const conv = m.conversation;

    // Calculate unread count
    const unreadCount = await prisma.message.count({
      where: unreadMessageWhere(conv.id, userId, m.lastReadAt),
    });

    let isReadOnly = false;
    let coverSignedUrl: string | null = null;

    if (conv.type === ConversationType.PRIVATE) {
      const otherMember = conv.members.find((mem) => mem.userId !== userId);
      if (otherMember) {
        const blocked = await isBlockedBetween(userId, otherMember.userId);
        const deleted = otherMember.user.status === 'DELETED';
        isReadOnly = blocked || deleted;
      }
    } else if (conv.club && conv.club.visibility === 'PRIVATE' && conv.club.coverPath) {
      coverSignedUrl = await storage.createSignedUrl(env.SUPABASE_PRIVATE_BUCKET, conv.club.coverPath, 600);
    }

    summaries.push(
      serializeConversationSummary(conv, userId, {
        unreadCount,
        isReadOnly,
        coverSignedUrl,
      })
    );
  }

  // Sort by latest message date or conversation creation
  summaries.sort((a, b) => {
    const timeA = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : 0;
    const timeB = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : 0;
    return timeB - timeA;
  });

  return summaries;
}

export async function getConversationSummary(
  conversationId: string,
  userId: string
): Promise<ConversationSummaryDTO> {
  const membership = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    include: {
      conversation: {
        include: {
          club: true,
          members: {
            where: { leftAt: null },
            include: { user: true },
          },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { sender: true },
          },
        },
      },
    },
  });

  if (!membership || membership.leftAt) {
    throw new ApiError(404, 'NOT_FOUND', 'Conversation not found.');
  }

  const conv = membership.conversation;
  const unreadCount = await prisma.message.count({
    where: unreadMessageWhere(conv.id, userId, membership.lastReadAt),
  });

  let isReadOnly = false;
  let coverSignedUrl: string | null = null;

  if (conv.type === ConversationType.PRIVATE) {
    const otherMember = conv.members.find((mem) => mem.userId !== userId);
    if (otherMember) {
      const blocked = await isBlockedBetween(userId, otherMember.userId);
      const deleted = otherMember.user.status === 'DELETED';
      isReadOnly = blocked || deleted;
    }
  } else if (conv.club && conv.club.visibility === 'PRIVATE' && conv.club.coverPath) {
    coverSignedUrl = await storage.createSignedUrl(env.SUPABASE_PRIVATE_BUCKET, conv.club.coverPath, 600);
  }

  return serializeConversationSummary(conv, userId, {
    unreadCount,
    isReadOnly,
    coverSignedUrl,
  });
}

export async function listConversationMessages(
  conversationId: string,
  userId: string,
  cursor?: string,
  limit = DEFAULT_MESSAGE_PAGE_SIZE
): Promise<{ items: MessageDTO[]; nextCursor: string | null }> {
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_MESSAGE_PAGE_SIZE) {
    throw new ApiError(400, 'INVALID_PAGINATION', 'Message page size must be an integer from 1 to 50.');
  }

  if (cursor !== undefined && (cursor.length === 0 || cursor.length > 256)) {
    throw new ApiError(400, 'INVALID_CURSOR', 'The message cursor is invalid.');
  }

  const decoded = decodeCursor(cursor);
  if (cursor !== undefined && (!decoded || !UUID_PATTERN.test(decoded.id))) {
    throw new ApiError(400, 'INVALID_CURSOR', 'The message cursor is invalid.');
  }

  const messages = await withTransaction(async (tx) => {
    const membership = await tx.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });
    if (!membership || membership.leftAt) {
      throw new ApiError(404, 'NOT_FOUND', 'Conversation not found.');
    }

    const where: Prisma.MessageWhereInput = {
      conversationId,
      ...(decoded && {
        OR: [
          { createdAt: { lt: decoded.createdAt } },
          { createdAt: decoded.createdAt, id: { lt: decoded.id } },
        ],
      }),
    };

    return tx.message.findMany({
      where,
      take: limit + 1,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });
  });

  const hasMore = messages.length > limit;
  const items = hasMore ? messages.slice(0, limit) : messages;
  const lastItem = items[items.length - 1];
  const nextCursor = hasMore && lastItem ? encodeCursor(lastItem.createdAt, lastItem.id) : null;

  return {
    items: items.map((m) => serializeMessage(m, userId)),
    nextCursor,
  };
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  body: string
): Promise<MessageDTO> {
  if (typeof body !== 'string') {
    throw new ApiError(400, 'INVALID_BODY', 'Message must be between 1 and 2000 characters.');
  }
  const trimmed = body.replace(/\0/g, '').trim();
  if (!trimmed || trimmed.length > MAX_MESSAGE_LENGTH) {
    throw new ApiError(400, 'INVALID_BODY', 'Message must be between 1 and 2000 characters.');
  }

  const message = await withTransaction(async (tx, ctx) => {
    const membership = await tx.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: senderId } },
      include: {
        conversation: {
          include: {
            members: { where: { leftAt: null }, include: { user: true } },
          },
        },
      },
    });

    if (!membership || membership.leftAt) {
      throw new ApiError(404, 'NOT_FOUND', 'Conversation not found.');
    }

    const conv = membership.conversation;
    if (conv.type === ConversationType.PRIVATE) {
      const otherMember = conv.members.find((member) => member.userId !== senderId);
      if (!otherMember || otherMember.user.status === 'DELETED') {
        throw new ApiError(403, 'CONVERSATION_READ_ONLY', 'Cannot send messages to a deleted user.');
      }
      if (await isBlockedBetween(senderId, otherMember.userId, tx)) {
        throw new ApiError(403, 'CONVERSATION_READ_ONLY', 'Cannot send messages when blocked.');
      }
    }

    const newMsg = await tx.message.create({
      data: {
        conversationId,
        senderId,
        body: trimmed,
      },
      include: {
        sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });

    // Update sender's read marker
    const updatedMember = await tx.conversationMember.updateMany({
      where: { conversationId, userId: senderId, leftAt: null },
      data: { lastReadAt: newMsg.createdAt },
    });
    if (updatedMember.count !== 1) {
      throw new ApiError(404, 'NOT_FOUND', 'Conversation not found.');
    }

    // Notify other active members
    for (const mem of conv.members) {
      if (mem.userId !== senderId) {
        await notify(tx, ctx, {
          recipientId: mem.userId,
          type: NotificationType.MESSAGE,
          actorId: senderId,
          conversationId,
        });
      }
    }

    ctx.afterCommit(() => {
      const dto = serializeMessage(newMsg, senderId);
      emitNewMessage(conversationId, dto);
    });

    return newMsg;
  });

  return serializeMessage(message, senderId);
}

export async function markConversationRead(conversationId: string, userId: string): Promise<void> {
  await withTransaction(async (tx) => {
    const membership = await tx.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });
    if (!membership || membership.leftAt) {
      throw new ApiError(404, 'NOT_FOUND', 'Conversation not found.');
    }

    const readAt = new Date();
    const updatedMember = await tx.conversationMember.updateMany({
      where: { conversationId, userId, leftAt: null },
      data: { lastReadAt: readAt },
    });
    if (updatedMember.count !== 1) {
      throw new ApiError(404, 'NOT_FOUND', 'Conversation not found.');
    }

    await tx.notification.updateMany({
      where: {
        recipientId: userId,
        conversationId,
        type: NotificationType.MESSAGE,
        readAt: null,
      },
      data: { readAt },
    });
  });
}
