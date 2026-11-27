import { describe, expect, it } from 'vitest';
import { listingFormSchema, normalizeIsbn } from './listing.schema';

const validListing = {
  title: 'The Left Hand of Darkness',
  author: 'Ursula K. Le Guin',
  isbn: '978-0441478125',
  genreId: 1,
  description: '',
  condition: 'GOOD',
  methods: ['BORROW'],
};

describe('listingFormSchema', () => {
  it('accepts a valid listing and normalizes its ISBN for submission', () => {
    expect(listingFormSchema.safeParse(validListing).success).toBe(true);
    expect(normalizeIsbn(validListing.isbn)).toBe('9780441478125');
  });

  it('rejects invalid ISBNs and listings without a sharing method', () => {
    expect(listingFormSchema.safeParse({ ...validListing, isbn: '1234567890' }).success).toBe(false);
    expect(listingFormSchema.safeParse({ ...validListing, methods: [] }).success).toBe(false);
  });
});
