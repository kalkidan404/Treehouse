import { z } from 'zod';

export const openPrivateConversationSchema = z.object({
  userId: z.string().uuid(),
});

export const conversationIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const listMessagesQuerySchema = z.object({
  cursor: z.string().min(1).max(256).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(24),
});

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(2000, 'Message cannot exceed 2000 characters'),
});
