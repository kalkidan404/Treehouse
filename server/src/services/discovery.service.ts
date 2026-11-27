import { prisma } from '../lib/prisma.js';
import { Availability, ListingMethod, Prisma, UserStatus } from '@prisma/client';
import { decodeCursor, encodeCursor } from '../lib/cursor.js';
import { getBlockedUserIds } from '../policies/block.policy.js';
import { ApiError } from '../lib/errors.js';
import {
  ListingSummaryDTO,
  serializeListingSummary,
} from '../serializers/listing.serializer.js';
import { HomeDTO, serializeHome } from '../serializers/home.serializer.js';

interface TitleCursor {
  title: string;
  id: string;
}

function encodeTitleCursor(title: string, id: string): string {
  return Buffer.from(JSON.stringify([title, id]), 'utf8').toString('base64url');
}

function decodeTitleCursor(cursor: string): TitleCursor | null {
  try {
    const value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (
      !Array.isArray(value) ||
      typeof value[0] !== 'string' ||
      typeof value[1] !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value[1])
    ) {
      return null;
    }
    return { title: value[0], id: value[1] };
  } catch {
    return null;
  }
}

export async function searchListings(
  params: {
    q?: string;
    genre?: string;
    author?: string;
    country?: string;
    city?: string;
    availability?: Availability;
    method?: ListingMethod;
    sort?: 'newest' | 'title';
    cursor?: string;
    limit?: number;
  },
  viewerId?: string | null
): Promise<{ items: ListingSummaryDTO[]; nextCursor: string | null }> {
  const limit = params.limit ?? 24;
  const sort = params.sort ?? 'newest';
  const decoded = params.cursor && sort === 'newest' ? decodeCursor(params.cursor) : null;
  const titleCursor =
    params.cursor && sort === 'title' ? decodeTitleCursor(params.cursor) : null;
  if (params.cursor && !decoded && !titleCursor) {
    throw new ApiError(400, 'INVALID_CURSOR', 'The listing cursor is invalid.');
  }
  const blockedUserIds = viewerId ? await getBlockedUserIds(viewerId) : [];

  const where: Prisma.ListingWhereInput = {
    deletedAt: null,
    hiddenAt: null,
    owner: {
      status: UserStatus.ACTIVE,
      ...(blockedUserIds.length > 0 && { id: { notIn: blockedUserIds } }),
      ...(params.country && { country: params.country.toUpperCase(), locationVisibility: 'PUBLIC' }),
      ...(params.city && { cityNormalized: params.city.toLowerCase().trim(), locationVisibility: 'PUBLIC' }),
    },
    images: { some: {} },
    ...(params.availability && { availability: params.availability }),
    ...(params.method && { methods: { some: { method: params.method } } }),
    ...(params.genre && { genre: { slug: params.genre.toLowerCase() } }),
    ...(params.author && { author: { contains: params.author, mode: 'insensitive' } }),
  };

  const and: Prisma.ListingWhereInput[] = [];
  if (params.q) {
    and.push({
      OR: [
        { title: { contains: params.q, mode: 'insensitive' } },
        { author: { contains: params.q, mode: 'insensitive' } },
        { isbn: params.q.replace(/[-\s]/g, '').toUpperCase() },
      ],
    });
  }
  if (decoded) {
    and.push({
      OR: [
        { createdAt: { lt: decoded.createdAt } },
        { createdAt: decoded.createdAt, id: { lt: decoded.id } },
      ],
    });
  }
  if (titleCursor) {
    and.push({
      OR: [
        { title: { gt: titleCursor.title } },
        { title: titleCursor.title, id: { gt: titleCursor.id } },
      ],
    });
  }
  if (and.length > 0) where.AND = and;

  const orderBy: Prisma.ListingOrderByWithRelationInput[] =
    sort === 'title'
      ? [{ title: 'asc' }, { id: 'asc' }]
      : [{ createdAt: 'desc' }, { id: 'desc' }];

  const listings = await prisma.listing.findMany({
    where,
    take: limit + 1,
    orderBy,
    include: {
      owner: { select: { id: true, username: true, displayName: true, city: true, country: true, locationVisibility: true, avatarPath: true } },
      images: { orderBy: { sortOrder: 'asc' }, take: 1 },
      methods: true,
    },
  });

  const hasMore = listings.length > limit;
  const items = hasMore ? listings.slice(0, limit) : listings;
  const lastItem = items[items.length - 1];
  const nextCursor =
    hasMore && lastItem
      ? sort === 'title'
        ? encodeTitleCursor(lastItem.title, lastItem.id)
        : encodeCursor(lastItem.createdAt, lastItem.id)
      : null;

  return {
    items: items.map(serializeListingSummary),
    nextCursor,
  };
}

export async function getHomeContent(viewerId?: string | null): Promise<HomeDTO> {
  const blockedUserIds = viewerId ? await getBlockedUserIds(viewerId) : [];

  let viewerCountry: string | null = null;
  let viewerCity: string | null = null;
  if (viewerId) {
    const viewer = await prisma.user.findUnique({
      where: { id: viewerId },
      select: { country: true, cityNormalized: true },
    });
    if (viewer?.country) {
      viewerCountry = viewer.country;
      viewerCity = viewer.cityNormalized;
    }
  }

  const baseListingWhere: Prisma.ListingWhereInput = {
    deletedAt: null,
    hiddenAt: null,
    availability: Availability.AVAILABLE,
    owner: {
      status: UserStatus.ACTIVE,
      ...(blockedUserIds.length > 0 && { id: { notIn: blockedUserIds } }),
    },
    images: { some: {} },
  };

  // 1. Featured Shelf (12 most recently updated AVAILABLE, one per owner)
  const candidateListings = await prisma.listing.findMany({
    where: baseListingWhere,
    orderBy: { updatedAt: 'desc' },
    take: 40,
    include: {
      owner: { select: { id: true, username: true, displayName: true, city: true, country: true, locationVisibility: true, avatarPath: true } },
      images: { orderBy: { sortOrder: 'asc' }, take: 1 },
      methods: true,
    },
  });

  const seenOwners = new Set<string>();
  const featuredListings: any[] = [];
  for (const l of candidateListings) {
    if (!seenOwners.has(l.ownerId)) {
      seenOwners.add(l.ownerId);
      featuredListings.push(l);
      if (featuredListings.length >= 12) break;
    }
  }

  // 2. New arrivals prioritize the viewer's city, then country, then the wider library.
  const fetchArrivals = (where: Prisma.ListingWhereInput, take: number) =>
    take > 0
      ? prisma.listing.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take,
          include: {
            owner: { select: { id: true, username: true, displayName: true, city: true, country: true, locationVisibility: true, avatarPath: true } },
            images: { orderBy: { sortOrder: 'asc' }, take: 1 },
            methods: true,
          },
        })
      : Promise.resolve([]);

  const cityArrivals =
    viewerCountry && viewerCity
      ? await fetchArrivals(
          {
            ...baseListingWhere,
            owner: {
              status: UserStatus.ACTIVE,
              country: viewerCountry,
              cityNormalized: viewerCity,
              locationVisibility: 'PUBLIC',
              ...(blockedUserIds.length > 0 && { id: { notIn: blockedUserIds } }),
            },
          },
          12
        )
      : [];
  const countryArrivals = viewerCountry
    ? await fetchArrivals(
        {
          ...baseListingWhere,
          ...(cityArrivals.length > 0 && {
            id: { notIn: cityArrivals.map((listing) => listing.id) },
          }),
          owner: {
            status: UserStatus.ACTIVE,
            country: viewerCountry,
            locationVisibility: 'PUBLIC',
            ...(blockedUserIds.length > 0 && { id: { notIn: blockedUserIds } }),
          },
        },
        12 - cityArrivals.length
      )
    : [];
  const localizedIds = [...cityArrivals, ...countryArrivals].map((listing) => listing.id);
  const generalArrivals = await fetchArrivals(
    {
      ...baseListingWhere,
      ...(localizedIds.length > 0 && {
        id: { notIn: localizedIds },
      }),
      ...(blockedUserIds.length > 0 && {
        owner: {
          status: UserStatus.ACTIVE,
          id: { notIn: blockedUserIds },
        },
      }),
    },
    12 - localizedIds.length
  );
  const arrivals = [...cityArrivals, ...countryArrivals, ...generalArrivals];
  const localized = viewerCountry !== null;

  // 3. Available to borrow (12 newest offering BORROW)
  const toBorrowListings = await prisma.listing.findMany({
    where: {
      ...baseListingWhere,
      methods: { some: { method: ListingMethod.BORROW } },
    },
    orderBy: { createdAt: 'desc' },
    take: 12,
    include: {
      owner: { select: { id: true, username: true, displayName: true, city: true, country: true, locationVisibility: true, avatarPath: true } },
      images: { orderBy: { sortOrder: 'asc' }, take: 1 },
      methods: true,
    },
  });

  // 4. Real Stats
  const [booksListed, readers, clubs] = await Promise.all([
    prisma.listing.count({ where: { deletedAt: null, hiddenAt: null } }),
    prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
    prisma.bookClub.count({ where: { visibility: 'PUBLIC' } }),
  ]);

  return serializeHome(
    featuredListings,
    arrivals,
    localized,
    toBorrowListings,
    { booksListed, readers, clubs }
  );
}
