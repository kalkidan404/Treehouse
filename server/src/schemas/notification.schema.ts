import { z } from 'zod';

export const listNotificationsQuerySchema = z.object({
  unreadOnly: z
    .union([z.enum(['true', 'false']), z.boolean()])
    .optional()
    .transform((val) => val === true || val === 'true'),
  cursor: z.string().min(1).max(256).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(24),
});

export const markNotificationReadParamsSchema = z.object({
  id: z.string().uuid(),
});
