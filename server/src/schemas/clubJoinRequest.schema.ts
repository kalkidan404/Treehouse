import { z } from 'zod';

export const clubJoinRequestIdParamSchema = z.object({
  id: z.string().uuid(),
});
