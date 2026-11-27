import { z } from 'zod';
import { Condition, Availability, ListingMethod } from '@prisma/client';
import { normalizeIsbn } from '../utils/isbn.js';

export const createListingSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200, 'Title must be at most 200 characters').trim(),
  author: z.string().min(1, 'Author is required').max(200, 'Author must be at most 200 characters').trim(),
  isbn: z
    .string()
    .nullable()
    .optional()
    .transform((val) => (val ? normalizeIsbn(val) : null))
    .refine((val) => val === undefined || val === null || val.length === 10 || val.length === 13, {
      message: 'Invalid ISBN-10 or ISBN-13 checksum',
    }),
  genreId: z.coerce.number().int(),
  description: z.string().max(2000, 'Description must be at most 2000 characters').nullable().optional(),
  condition: z.nativeEnum(Condition),
  methods: z
    .array(z.nativeEnum(ListingMethod))
    .min(1, 'Select at least one sharing option')
    .max(4)
    .refine((arr) => new Set(arr).size === arr.length, {
      message: 'Duplicate sharing options are not allowed',
    }),
});

export const updateListingSchema = z.object({
  title: z.string().min(1).max(200).trim().optional(),
  author: z.string().min(1).max(200).trim().optional(),
  isbn: z
    .string()
    .nullable()
    .optional()
    .transform((val) => (val ? normalizeIsbn(val) : null))
    .refine((val) => val === undefined || val === null || val.length === 10 || val.length === 13, {
      message: 'Invalid ISBN-10 or ISBN-13 checksum',
    }),
  genreId: z.coerce.number().int().optional(),
  description: z.string().max(2000).nullable().optional(),
  condition: z.nativeEnum(Condition).optional(),
  methods: z
    .array(z.nativeEnum(ListingMethod))
    .min(1, 'At least one sharing method must remain')
    .max(4)
    .refine((arr) => new Set(arr).size === arr.length, {
      message: 'Duplicate methods not allowed',
    })
    .optional(),
});

export const setAvailabilitySchema = z.object({
  availability: z.nativeEnum(Availability),
});

export const reorderImagesSchema = z.object({
  imageIds: z.array(z.string().uuid()).min(1),
});

export const listingIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const listingImageParamsSchema = z.object({
  id: z.string().uuid(),
  imageId: z.string().uuid(),
});
