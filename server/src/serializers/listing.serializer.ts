import { Availability, Condition, ListingMethod } from '@prisma/client';
import { storage } from '../lib/storage.js';
import { env } from '../config/env.js';
import { serializeAvatarUrl } from './user.serializer.js';

export interface ListingImageDTO {
  id: string;
  url: string;
  thumbUrl: string;
  sortOrder: number;
}

export interface ListingSummaryDTO {
  id: string;
  title: string;
  author: string;
  condition: Condition;
  availability: Availability;
  methods: ListingMethod[];
  coverThumbUrl: string | null;
  owner: {
    id: string;
    username: string;
    displayName: string;
    city: string | null;
    country: string | null;
    avatarUrl: string | null;
  };
  createdAt: string;
}

export interface ListingDetailDTO {
  id: string;
  title: string;
  author: string;
  isbn: string | null;
  genre: {
    id: number;
    slug: string;
    name: string;
  };
  description: string | null;
  condition: Condition;
  availability: Availability;
  methods: ListingMethod[];
  images: ListingImageDTO[];
  owner: {
    id: string;
    username: string;
    displayName: string;
    city: string | null;
    country: string | null;
    avatarUrl: string | null;
  };
  pendingRequest?: {
    id: string;
    requestedMethod: string;
    status: string;
  } | null;
  viewer?: {
    isOwner: boolean;
    canRequest: boolean;
    isBlocked: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export function serializeImageUrl(imagePath?: string | null): string {
  if (!imagePath) return '';
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) return imagePath;
  return storage.getPublicUrl(env.SUPABASE_PUBLIC_BUCKET, imagePath);
}

export function serializeListingSummary(listing: any): ListingSummaryDTO {
  const coverImage = listing.images && listing.images.length > 0 ? listing.images[0] : null;
  const methods = (listing.methods || []).map((m: any) => (typeof m === 'string' ? m : m.method));

  const showLocation = listing.owner?.locationVisibility === 'PUBLIC';

  return {
    id: listing.id,
    title: listing.title,
    author: listing.author,
    condition: listing.condition,
    availability: listing.availability,
    methods,
    coverThumbUrl: coverImage ? serializeImageUrl(coverImage.thumbPath || coverImage.path) : null,
    owner: {
      id: listing.owner.id,
      username: listing.owner.username,
      displayName: listing.owner.displayName,
      city: showLocation ? listing.owner.city : null,
      country: showLocation ? listing.owner.country : null,
      avatarUrl: serializeAvatarUrl(listing.owner.avatarPath),
    },
    createdAt: listing.createdAt.toISOString(),
  };
}

export function serializeListingDetail(
  listing: any,
  viewerId?: string | null,
  options?: {
    pendingRequest?: any;
    isBlocked?: boolean;
  }
): ListingDetailDTO {
  const isOwner = viewerId === listing.ownerId;
  const showLocation = isOwner || listing.owner?.locationVisibility === 'PUBLIC';
  const methods = (listing.methods || []).map((m: any) => (typeof m === 'string' ? m : m.method));

  const images: ListingImageDTO[] = (listing.images || []).map((img: any) => ({
    id: img.id,
    url: serializeImageUrl(img.path),
    thumbUrl: serializeImageUrl(img.thumbPath || img.path),
    sortOrder: img.sortOrder,
  }));

  const canRequest =
    !!viewerId &&
    !isOwner &&
    listing.availability === Availability.AVAILABLE &&
    !options?.pendingRequest &&
    !options?.isBlocked;

  return {
    id: listing.id,
    title: listing.title,
    author: listing.author,
    isbn: listing.isbn,
    genre: {
      id: listing.genre?.id || listing.genreId,
      slug: listing.genre?.slug || '',
      name: listing.genre?.name || '',
    },
    description: listing.description,
    condition: listing.condition,
    availability: listing.availability,
    methods,
    images,
    owner: {
      id: listing.owner.id,
      username: listing.owner.username,
      displayName: listing.owner.displayName,
      city: showLocation ? listing.owner.city : null,
      country: showLocation ? listing.owner.country : null,
      avatarUrl: serializeAvatarUrl(listing.owner.avatarPath),
    },
    pendingRequest: options?.pendingRequest
      ? {
          id: options.pendingRequest.id,
          requestedMethod: options.pendingRequest.requestedMethod,
          status: options.pendingRequest.status,
        }
      : null,
    viewer: {
      isOwner,
      canRequest,
      isBlocked: !!options?.isBlocked,
    },
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
  };
}
