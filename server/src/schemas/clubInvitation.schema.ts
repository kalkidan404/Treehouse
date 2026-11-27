import { z } from 'zod';

export const createClubInvitationSchema = z.object({
  userId: z.string().uuid(),
});

export const clubInvitationIdParamSchema = z.object({
  id: z.string().uuid(),
});
