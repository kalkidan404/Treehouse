import { z } from 'zod';
import { RequestMethod, RequestStatus } from '@prisma/client';

export const createBookRequestSchema = z.object({
  requestedMethod: z.nativeEnum(RequestMethod),
  note: z.string().max(300, 'Note must be at most 300 characters').nullable().optional(),
});

export const listRequestsQuerySchema = z.object({
  direction: z.enum(['incoming', 'outgoing']).default('incoming'),
  status: z.nativeEnum(RequestStatus).optional(),
  listingId: z.string().uuid().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(24),
});

export const requestIdParamSchema = z.object({
  id: z.string().uuid(),
});
