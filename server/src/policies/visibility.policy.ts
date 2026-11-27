import { LocationVisibility, User, UserStatus } from '@prisma/client';
import { isBlockedBetween } from './block.policy.js';

export interface ViewerContext {
  id: string;
  role: string;
}

export async function canViewListing(
  listing: {
    deletedAt: Date | null;
    hiddenAt: Date | null;
    ownerId: string;
    owner?: { status: UserStatus };
    images?: any[];
  },
  viewer?: ViewerContext | null
): Promise<boolean> {
  // Soft deleted or admin-hidden
  if (listing.deletedAt || listing.hiddenAt) {
    return viewer?.id === listing.ownerId;
  }

  // Owner must be active
  if (listing.owner && listing.owner.status !== UserStatus.ACTIVE) {
    return false;
  }

  // Must have at least 1 image to appear to non-owners
  if (listing.images && listing.images.length === 0 && viewer?.id !== listing.ownerId) {
    return false;
  }

  // Block check
  if (viewer && (await isBlockedBetween(viewer.id, listing.ownerId))) {
    return false;
  }

  return true;
}

export function filterLocationForViewer(
  user: {
    id: string;
    city: string | null;
    country: string | null;
    locationVisibility: LocationVisibility;
  },
  viewer?: ViewerContext | null
): { city: string | null; country: string | null } {
  const isMe = viewer?.id === user.id;
  if (isMe || user.locationVisibility === LocationVisibility.PUBLIC) {
    return { city: user.city, country: user.country };
  }
  return { city: null, country: null };
}
