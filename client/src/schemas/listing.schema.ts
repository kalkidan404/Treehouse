import { z } from 'zod';

export const LISTING_METHODS = ['BORROW', 'SWAP', 'SELL', 'RENT'] as const;
export const LISTING_CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR', 'POOR'] as const;

function isValidIsbn(value: string): boolean {
  const isbn = value.replace(/[-\s]/g, '').toUpperCase();

  if (/^\d{9}[\dX]$/.test(isbn)) {
    const sum = [...isbn].reduce(
      (total, digit, index) => total + (digit === 'X' ? 10 : Number(digit)) * (10 - index),
      0
    );
    return sum % 11 === 0;
  }

  if (/^\d{13}$/.test(isbn)) {
    const sum = [...isbn.slice(0, 12)].reduce(
      (total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3),
      0
    );
    return (10 - (sum % 10)) % 10 === Number(isbn[12]);
  }

  return false;
}

export const listingFormSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  author: z.string().trim().min(1, 'Author is required').max(200),
  isbn: z
    .string()
    .trim()
    .max(20, 'ISBN must be at most 20 characters')
    .refine((value) => !value || isValidIsbn(value), 'Enter a valid ISBN-10 or ISBN-13'),
  genreId: z.number().int().positive('Choose a genre'),
  description: z.string().max(2000, 'Description must be at most 2000 characters'),
  condition: z.enum(LISTING_CONDITIONS),
  methods: z
    .array(z.enum(LISTING_METHODS))
    .min(1, 'Choose at least one sharing method')
    .refine((methods) => new Set(methods).size === methods.length, 'Methods must be unique'),
});

export type ListingFormValues = z.infer<typeof listingFormSchema>;

export function normalizeIsbn(value: string): string | null {
  const normalized = value.replace(/[-\s]/g, '').toUpperCase();
  return normalized || null;
}
