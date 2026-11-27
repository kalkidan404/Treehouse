import { Server as HttpServer } from 'node:http';
import { Server, Socket } from 'socket.io';
import { verifyAccessToken } from './tokens.js';
import { prisma } from './prisma.js';
import { logger } from './logger.js';
import { env } from '../config/env.js';
import { joinSocketToConversation } from '../realtime/rooms.js';

const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

interface ConversationSubscription {
  conversationId?: unknown;
}

interface SubscriptionAcknowledgement {
  (result: { success: boolean; code?: 'INVALID_CONVERSATION' | 'NOT_FOUND' }): void;
}

let io: Server | null = null;

export function initSocketIO(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: env.CORS_ORIGINS.split(',').map((o) => o.trim()),
      credentials: true,
    },
  });

  // Auth handshake middleware
  io.use(async (socket: Socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

    if (!token) {
      return next(new Error('Authentication token required'));
    }

    const payload = verifyAccessToken(token);
    if (!payload) {
      return next(new Error('Invalid or expired token'));
    }

    try {
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, status: true },
      });

      if (!user || user.status !== 'ACTIVE') {
        return next(new Error('User inactive or suspended'));
      }

      socket.data.userId = user.id;
      next();
    } catch (err: any) {
      next(err);
    }
  });

  io.on('connection', async (socket: Socket) => {
    const userId = socket.data.userId;
    logger.debug(`[socket] User connected: ${userId} (${socket.id})`);

    // Join user's personal notification room
    socket.join(`user:${userId}`);

    socket.on(
      'conversation:subscribe',
      async (payload: ConversationSubscription, acknowledge?: SubscriptionAcknowledgement) => {
        if (typeof acknowledge !== 'function') return;
        const conversationId = payload?.conversationId;
        if (typeof conversationId !== 'string' || !UUID_PATTERN.test(conversationId)) {
          acknowledge({ success: false, code: 'INVALID_CONVERSATION' });
          return;
        }

        try {
          const joined = await joinSocketToConversation(socket, conversationId);
          acknowledge(joined
            ? { success: true }
            : { success: false, code: 'NOT_FOUND' });
        } catch (err) {
          logger.error({ err, conversationId, userId }, '[socket] Conversation authorization failed');
          acknowledge({ success: false, code: 'NOT_FOUND' });
        }
      }
    );

    socket.on('disconnect', () => {
      logger.debug(`[socket] User disconnected: ${userId} (${socket.id})`);
    });
  });

  return io;
}

export function getIO(): Server {
  if (!io) {
    throw new Error('Socket.IO has not been initialized');
  }
  return io;
}
