import { z } from 'zod';
import { LocationVisibility } from '@prisma/client';
import { isValidCountryCode } from '../utils/countries.js';

export const updateProfileSchema = z
  .object({
    displayName: z.string().min(2).max(50).optional(),
    bio: z.string().max(500).nullable().optional(),
    city: z.string().max(80).nullable().optional(),
    country: z.string().nullable().optional(),
    locationVisibility: z.nativeEnum(LocationVisibility).optional(),
    interestIds: z.array(z.number().int()).max(8, 'Maximum of 8 interests allowed').optional(),
    currentlyReading: z
      .object({
        title: z.string().max(200),
        author: z.string().max(200),
      })
      .nullable()
      .optional(),
  })
  .refine(
    (data) => {
      // If city is non-empty, country must be provided and valid
      if (data.city && data.city.trim().length > 0) {
        return !!data.country && isValidCountryCode(data.country);
      }
      return true;
    },
    {
      message: 'Country is required when city is provided, and must be a valid ISO code.',
      path: ['country'],
    }
  );

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Password confirmation is required'),
});

export const listReadersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  genre: z.string().optional(),
  country: z.string().trim().length(2).refine(isValidCountryCode).optional(),
  cursor: z.string().min(1).max(256).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(24),
});

export const usernameParamSchema = z.object({
  username: z.string().min(1),
});
