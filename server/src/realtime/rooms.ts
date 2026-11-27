import { prisma } from '../lib/prisma.js';
import { getIO } from '../lib/socket.js';
import { logger } from '../lib/logger.js';

const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

interface ConversationSocket {
  data: { userId?: string };
  join(room: string): void | Promise<void>;
  leave(room: string): void | Promise<void>;
}

export async function joinSocketToConversation(
  socket: ConversationSocket,
  conversationId: string
): Promise<boolean> {
  const userId = socket.data.userId as string | undefined;
  if (!userId || !UUID_PATTERN.test(conversationId)) return false;

  const membership = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { leftAt: true },
  });
  if (!membership || membership.leftAt) return false;

  const room = `conv:${conversationId}`;
  await socket.join(room);

  const currentMembership = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { leftAt: true },
  });
  if (!currentMembership || currentMembership.leftAt) {
    await socket.leave(room);
    return false;
  }

  return true;
}

export async function joinUserToConversation(userId: string, conversationId: string): Promise<void> {
  try {
    const io = getIO();
    const sockets = await io.in(`user:${userId}`).fetchSockets();
    for (const socket of sockets) {
      await joinSocketToConversation(socket, conversationId);
    }
  } catch (err) {
    logger.warn({ err, userId, conversationId }, '[realtime] Failed to join user to conversation room');
  }
}

export async function revokeUserFromAllConversations(userId: string): Promise<void> {
  try {
    const io = getIO();
    const sockets = await io.in(`user:${userId}`).fetchSockets();
    for (const socket of sockets) {
      for (const room of socket.rooms) {
        if (room.startsWith('conv:')) {
          const conversationId = room.slice('conv:'.length);
          await socket.leave(room);
          socket.emit('access:revoked', { conversationId });
        }
      }
    }
  } catch (err) {
    logger.warn({ err, userId }, '[realtime] Failed to revoke user from conversations');
  }
}

export async function revokeUserFromConversation(userId: string, conversationId: string): Promise<void> {
  try {
    const io = getIO();
    const sockets = await io.in(`user:${userId}`).fetchSockets();
    for (const socket of sockets) {
      socket.leave(`conv:${conversationId}`);
      socket.emit('access:revoked', { conversationId });
    }
  } catch (err) {
    logger.warn({ err, userId, conversationId }, '[realtime] Failed to revoke user from conversation');
  }
}
