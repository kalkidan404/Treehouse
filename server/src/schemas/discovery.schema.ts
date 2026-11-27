import { z } from 'zod';
import { Availability, ListingMethod } from '@prisma/client';

export const listListingsQuerySchema = z.object({
  q: z.string().optional(),
  genre: z.string().optional(),
  author: z.string().optional(),
  country: z
    .string()
    .trim()
    .regex(/^[a-z]{2}$/i, 'Country must be a two-letter ISO code')
    .transform((value) => value.toUpperCase())
    .optional(),
  city: z.string().trim().optional(),
  availability: z.nativeEnum(Availability).optional(),
  method: z.nativeEnum(ListingMethod).optional(),
  sort: z.enum(['newest', 'title']).default('newest'),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(24),
}).superRefine((query, ctx) => {
  if (query.city && !query.country) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['city'],
      message: 'Country is required when filtering by city',
    });
  }
});
