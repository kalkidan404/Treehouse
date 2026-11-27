import { z } from 'zod';
import { RequestStatus } from '@prisma/client';

export const sendFriendRequestSchema = z.object({
  recipientId: z.string().uuid(),
});

export const listFriendRequestsQuerySchema = z.object({
  direction: z.enum(['incoming', 'outgoing']).default('incoming'),
  status: z.nativeEnum(RequestStatus).optional(),
});

export const friendRequestIdParamSchema = z.object({
  id: z.string().uuid(),
});
