import { z } from 'zod';

export const addCollectionItemSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200, 'Title must be at most 200 characters').trim(),
  author: z.string().min(1, 'Author is required').max(200, 'Author must be at most 200 characters').trim(),
});

export const updateCollectionItemSchema = z.object({
  title: z.string().min(1).max(200).trim().optional(),
  author: z.string().min(1).max(200).trim().optional(),
});

export const collectionItemIdParamSchema = z.object({
  itemId: z.string().uuid(),
});
