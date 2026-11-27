import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    listing: { findMany: vi.fn(), count: vi.fn() },
    user: { findUnique: vi.fn(), count: vi.fn() },
    block: { findMany: vi.fn() },
    bookClub: { count: vi.fn() },
  },
}));
vi.mock('../src/config/env.js', () => ({
  env: { SUPABASE_PUBLIC_BUCKET: 'test-bucket' },
}));

import { prisma } from '../src/lib/prisma.js';
import { getHomeContent, searchListings } from '../src/services/discovery.service.js';

function makeListing(id: string, title: string) {
  return {
    id,
    title,
    author: 'A. Reader',
    condition: 'GOOD',
    availability: 'AVAILABLE',
    createdAt: new Date('2025-01-01T00:00:00.000Z'),
    owner: {
      id: `owner-${id}`,
      username: 'reader',
      displayName: 'Reader',
      city: 'Seattle',
      country: 'US',
      locationVisibility: 'PUBLIC',
      avatarPath: null,
    },
    images: [],
    methods: [],
  };
}

describe('discovery service', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma.listing.count).mockResolvedValue(0);
    vi.mocked(prisma.user.count).mockResolvedValue(0);
    vi.mocked(prisma.bookClub.count).mockResolvedValue(0);
    vi.mocked(prisma.block.findMany).mockResolvedValue([]);
  });

  it('continues title pagination without losing the search predicate', async () => {
    const firstPageRows = [
      makeListing('00000000-0000-4000-8000-000000000001', 'Amber'),
      makeListing('00000000-0000-4000-8000-000000000002', 'Birch'),
      makeListing('00000000-0000-4000-8000-000000000003', 'Cedar'),
    ];
    vi.mocked(prisma.listing.findMany)
      .mockResolvedValueOnce(firstPageRows as never)
      .mockResolvedValueOnce([]);

    const firstPage = await searchListings({ q: 'river', sort: 'title', limit: 2 });
    expect(firstPage.items.map((item) => item.title)).toEqual(['Amber', 'Birch']);
    expect(firstPage.nextCursor).toBeTruthy();

    await searchListings({
      q: 'river',
      sort: 'title',
      limit: 2,
      cursor: firstPage.nextCursor ?? undefined,
    });

    const secondQuery = vi.mocked(prisma.listing.findMany).mock.calls[1]?.[0];
    if (!secondQuery) throw new Error('Expected the second title page query.');
    expect(secondQuery.orderBy).toEqual([{ title: 'asc' }, { id: 'asc' }]);
    expect(secondQuery.where?.AND).toEqual([
      {
        OR: [
          { title: { contains: 'river', mode: 'insensitive' } },
          { author: { contains: 'river', mode: 'insensitive' } },
          { isbn: 'RIVER' },
        ],
      },
      {
        OR: [
          { title: { gt: 'Birch' } },
          { title: 'Birch', id: { gt: '00000000-0000-4000-8000-000000000002' } },
        ],
      },
    ]);
  });

  it('fills homepage arrivals from city, then country, then the wider library', async () => {
    const cityBook = makeListing('city-book', 'City book');
    const countryBook = makeListing('country-book', 'Country book');
    const globalBook = makeListing('global-book', 'Global book');
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      country: 'US',
      cityNormalized: 'seattle',
    } as never);
    vi.mocked(prisma.listing.findMany)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([cityBook] as never)
      .mockResolvedValueOnce([countryBook] as never)
      .mockResolvedValueOnce([globalBook] as never)
      .mockResolvedValueOnce([]);

    const home = await getHomeContent('viewer-id');

    expect(home.newArrivals).toMatchObject({
      localized: true,
      items: [{ id: 'city-book' }, { id: 'country-book' }, { id: 'global-book' }],
    });
    const countryQuery = vi.mocked(prisma.listing.findMany).mock.calls[2]?.[0];
    const globalQuery = vi.mocked(prisma.listing.findMany).mock.calls[3]?.[0];
    if (!countryQuery || !globalQuery) throw new Error('Expected localized arrival queries.');
    expect(countryQuery.where?.owner).toMatchObject({ country: 'US', locationVisibility: 'PUBLIC' });
    expect(countryQuery.where?.id).toEqual({ notIn: ['city-book'] });
    expect(globalQuery.where?.id).toEqual({ notIn: ['city-book', 'country-book'] });
  });
});
