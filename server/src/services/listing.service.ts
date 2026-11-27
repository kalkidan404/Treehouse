import { prisma } from '../lib/prisma.js';
import { withTransaction } from '../lib/tx.js';
import { ApiError } from '../lib/errors.js';
import { storage } from '../lib/storage.js';
import { processListingImage } from '../lib/images.js';
import { env } from '../config/env.js';
import { isBlockedBetween } from '../policies/block.policy.js';
import { notify } from './notification.service.js';
import {
  serializeListingDetail,
  serializeListingSummary,
  ListingDetailDTO,
  ListingSummaryDTO,
} from '../serializers/listing.serializer.js';
import { Availability, Condition, ListingMethod, NotificationType, RequestStatus } from '@prisma/client';

export async function createListing(
  ownerId: string,
  input: {
    title: string;
    author: string;
    isbn?: string | null;
    genreId: number;
    description?: string | null;
    condition: Condition;
    methods: ListingMethod[];
  }
): Promise<ListingDetailDTO> {
  const genre = await prisma.genre.findUnique({ where: { id: input.genreId } });
  if (!genre) {
    throw new ApiError(400, 'INVALID_GENRE', 'The specified genre does not exist.');
  }

  const listing = await withTransaction(async (tx) => {
    const created = await tx.listing.create({
      data: {
        ownerId,
        title: input.title.trim(),
        author: input.author.trim(),
        isbn: input.isbn || null,
        genreId: input.genreId,
        description: input.description ? input.description.trim() : null,
        condition: input.condition,
        availability: Availability.AVAILABLE,
      },
    });

    await tx.listingMethodOffering.createMany({
      data: input.methods.map((method) => ({
        listingId: created.id,
        method,
      })),
    });

    return await tx.listing.findUnique({
      where: { id: created.id },
      include: {
        owner: { select: { id: true, username: true, displayName: true, city: true, country: true, locationVisibility: true, avatarPath: true } },
        genre: true,
        images: { orderBy: { sortOrder: 'asc' } },
        methods: true,
      },
    });
  });

  return serializeListingDetail(listing!, ownerId);
}

export async function updateListing(
  ownerId: string,
  listingId: string,
  patch: {
    title?: string;
    author?: string;
    isbn?: string | null;
    genreId?: number;
    description?: string | null;
    condition?: Condition;
    methods?: ListingMethod[];
  }
): Promise<ListingDetailDTO> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { ownerId: true, deletedAt: true },
  });

  if (!listing || listing.deletedAt || listing.ownerId !== ownerId) {
    throw new ApiError(404, 'NOT_FOUND', 'Listing not found.');
  }

  if (patch.genreId) {
    const genre = await prisma.genre.findUnique({ where: { id: patch.genreId } });
    if (!genre) {
      throw new ApiError(400, 'INVALID_GENRE', 'Genre does not exist.');
    }
  }

  const updated = await withTransaction(async (tx) => {
    if (patch.methods !== undefined) {
      await tx.listingMethodOffering.deleteMany({ where: { listingId } });
      await tx.listingMethodOffering.createMany({
        data: patch.methods.map((method) => ({ listingId, method })),
      });
    }

    return await tx.listing.update({
      where: { id: listingId },
      data: {
        ...(patch.title && { title: patch.title.trim() }),
        ...(patch.author && { author: patch.author.trim() }),
        ...(patch.isbn !== undefined && { isbn: patch.isbn }),
        ...(patch.genreId && { genreId: patch.genreId }),
        ...(patch.description !== undefined && { description: patch.description ? patch.description.trim() : null }),
        ...(patch.condition && { condition: patch.condition }),
      },
      include: {
        owner: { select: { id: true, username: true, displayName: true, city: true, country: true, locationVisibility: true, avatarPath: true } },
        genre: true,
        images: { orderBy: { sortOrder: 'asc' } },
        methods: true,
      },
    });
  });

  return serializeListingDetail(updated, ownerId);
}

export async function deleteListing(ownerId: string, listingId: string): Promise<void> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: {
      images: true,
      requests: {
        where: { status: RequestStatus.PENDING },
      },
    },
  });

  if (!listing || listing.deletedAt || listing.ownerId !== ownerId) {
    throw new ApiError(404, 'NOT_FOUND', 'Listing not found.');
  }

  const imagesToDelete = [...listing.images];

  await withTransaction(async (tx, ctx) => {
    // Soft delete listing
    await tx.listing.update({
      where: { id: listingId },
      data: { deletedAt: new Date() },
    });

    // Cancel all pending requests and notify requesters
    for (const req of listing.requests) {
      await tx.bookRequest.update({
        where: { id: req.id },
        data: { status: RequestStatus.CANCELLED, respondedAt: new Date() },
      });

      await notify(tx, ctx, {
        recipientId: req.requesterId,
        type: NotificationType.BOOK_REQUEST_CANCELLED,
        actorId: ownerId,
        bookRequestId: req.id,
      });
    }
  });

  // Cleanup storage objects
  for (const img of imagesToDelete) {
    await storage.delete(env.SUPABASE_PUBLIC_BUCKET, img.path);
    if (img.thumbPath) {
      await storage.delete(env.SUPABASE_PUBLIC_BUCKET, img.thumbPath);
    }
  }
}

export async function setListingAvailability(
  ownerId: string,
  listingId: string,
  availability: Availability
): Promise<ListingDetailDTO> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { ownerId: true, deletedAt: true },
  });

  if (!listing || listing.deletedAt || listing.ownerId !== ownerId) {
    throw new ApiError(404, 'NOT_FOUND', 'Listing not found.');
  }

  const updated = await prisma.listing.update({
    where: { id: listingId },
    data: { availability },
    include: {
      owner: { select: { id: true, username: true, displayName: true, city: true, country: true, locationVisibility: true, avatarPath: true } },
      genre: true,
      images: { orderBy: { sortOrder: 'asc' } },
      methods: true,
    },
  });

  return serializeListingDetail(updated, ownerId);
}

export async function uploadListingImage(
  ownerId: string,
  listingId: string,
  buffer: Buffer
): Promise<{ id: string; url: string; thumbUrl: string }> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: {
      images: { select: { id: true, sortOrder: true } },
    },
  });

  if (!listing || listing.deletedAt || listing.ownerId !== ownerId) {
    throw new ApiError(404, 'NOT_FOUND', 'Listing not found.');
  }

  if (listing.images.length >= 5) {
    throw new ApiError(409, 'IMAGE_LIMIT_REACHED', 'A listing may have at most 5 photos.');
  }

  const { full, thumb } = await processListingImage(buffer);
  const timestamp = Date.now();
  const fullPath = `listings/${listingId}/${timestamp}.webp`;
  const thumbPath = `listings/${listingId}/${timestamp}-thumb.webp`;

  await storage.upload(env.SUPABASE_PUBLIC_BUCKET, fullPath, full, 'image/webp');
  await storage.upload(env.SUPABASE_PUBLIC_BUCKET, thumbPath, thumb, 'image/webp');

  const maxOrder = listing.images.reduce((max, img) => Math.max(max, img.sortOrder), -1);

  const imageRecord = await prisma.listingImage.create({
    data: {
      listingId,
      path: fullPath,
      thumbPath,
      sortOrder: maxOrder + 1,
    },
  });

  return {
    id: imageRecord.id,
    url: storage.getPublicUrl(env.SUPABASE_PUBLIC_BUCKET, fullPath),
    thumbUrl: storage.getPublicUrl(env.SUPABASE_PUBLIC_BUCKET, thumbPath),
  };
}

export async function reorderListingImages(
  ownerId: string,
  listingId: string,
  imageIds: string[]
): Promise<void> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: { images: true },
  });

  if (!listing || listing.deletedAt || listing.ownerId !== ownerId) {
    throw new ApiError(404, 'NOT_FOUND', 'Listing not found.');
  }

  const existingIds = new Set(listing.images.map((i) => i.id));
  if (imageIds.length !== listing.images.length || !imageIds.every((id) => existingIds.has(id))) {
    throw new ApiError(400, 'INVALID_IMAGE_LIST', 'Image list does not match listing images.');
  }

  await withTransaction(async (tx) => {
    for (let i = 0; i < imageIds.length; i++) {
      await tx.listingImage.update({
        where: { id: imageIds[i] },
        data: { sortOrder: i },
      });
    }
  });
}

export async function removeListingImage(
  ownerId: string,
  listingId: string,
  imageId: string
): Promise<void> {
  const image = await prisma.listingImage.findUnique({
    where: { id: imageId },
    include: { listing: true },
  });

  if (!image || image.listing.deletedAt || image.listing.ownerId !== ownerId) {
    throw new ApiError(404, 'NOT_FOUND', 'Image not found.');
  }

  const imageCount = await prisma.listingImage.count({ where: { listingId } });
  if (imageCount <= 1) {
    throw new ApiError(409, 'LAST_IMAGE', 'A listing must keep at least one photo.');
  }

  await prisma.listingImage.delete({ where: { id: imageId } });

  await storage.delete(env.SUPABASE_PUBLIC_BUCKET, image.path);
  if (image.thumbPath) {
    await storage.delete(env.SUPABASE_PUBLIC_BUCKET, image.thumbPath);
  }
}

export async function getListingDetail(listingId: string, viewerId?: string | null): Promise<ListingDetailDTO> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: {
      owner: { select: { id: true, username: true, displayName: true, city: true, country: true, locationVisibility: true, avatarPath: true, status: true } },
      genre: true,
      images: { orderBy: { sortOrder: 'asc' } },
      methods: true,
    },
  });

  if (!listing || listing.deletedAt || listing.owner.status !== 'ACTIVE') {
    throw new ApiError(404, 'NOT_FOUND', 'Listing not found.');
  }

  if (listing.hiddenAt && listing.ownerId !== viewerId) {
    throw new ApiError(404, 'NOT_FOUND', 'Listing not found.');
  }

  let isBlocked = false;
  if (viewerId) {
    isBlocked = await isBlockedBetween(viewerId, listing.ownerId);
    if (isBlocked && viewerId !== listing.ownerId) {
      throw new ApiError(404, 'NOT_FOUND', 'Listing not found.');
    }
  }

  let pendingRequest = null;
  if (viewerId && viewerId !== listing.ownerId) {
    pendingRequest = await prisma.bookRequest.findFirst({
      where: {
        listingId,
        requesterId: viewerId,
        status: RequestStatus.PENDING,
      },
      select: {
        id: true,
        requestedMethod: true,
        status: true,
      },
    });
  }

  return serializeListingDetail(listing, viewerId, {
    pendingRequest,
    isBlocked,
  });
}

export async function getMyShelf(ownerId: string): Promise<ListingSummaryDTO[]> {
  const listings = await prisma.listing.findMany({
    where: {
      ownerId,
      deletedAt: null,
    },
    include: {
      owner: { select: { id: true, username: true, displayName: true, city: true, country: true, locationVisibility: true, avatarPath: true } },
      images: { orderBy: { sortOrder: 'asc' }, take: 1 },
      methods: true,
      _count: {
        select: {
          requests: { where: { status: RequestStatus.PENDING } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return listings.map((listing) => ({
    ...serializeListingSummary(listing),
    pendingRequestCount: listing._count.requests,
  }));
}
