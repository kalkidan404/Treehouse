import { getIO } from '../lib/socket.js';
import { logger } from '../lib/logger.js';

export function emitNewMessage(conversationId: string, messageDTO: any): void {
  try {
    const io = getIO();
    io.to(`conv:${conversationId}`).emit('message:new', messageDTO);
  } catch (err) {
    logger.warn({ err, conversationId }, '[realtime] Failed to emit message:new');
  }
}

export function emitNewNotification(recipientId: string, notificationDTO: any): void {
  try {
    const io = getIO();
    io.to(`user:${recipientId}`).emit('notification:new', notificationDTO);
  } catch (err) {
    logger.warn({ err, recipientId }, '[realtime] Failed to emit notification:new');
  }
}
