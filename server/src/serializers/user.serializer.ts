import { LocationVisibility, User, UserRole } from '@prisma/client';
import { storage } from '../lib/storage.js';
import { env } from '../config/env.js';

export interface UserPrivateDTO {
  id: string;
  username: string;
  displayName: string;
  email: string;
  bio: string | null;
  avatarUrl: string | null;
  city: string | null;
  country: string | null;
  locationVisibility: LocationVisibility;
  currentReadingTitle: string | null;
  currentReadingAuthor: string | null;
  interests: Array<{ id: number; slug: string; name: string }>;
  role: UserRole;
  createdAt: string;
}

export interface UserPublicDTO {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  city: string | null;
  country: string | null;
  currentReadingTitle: string | null;
  currentReadingAuthor: string | null;
  interests: Array<{ id: number; slug: string; name: string }>;
  isMe: boolean;
  counts?: {
    activeListings: number;
    collection: number;
    friends: number;
  };
  viewer?: {
    relationshipState: 'NONE' | 'OUTGOING_PENDING' | 'INCOMING_PENDING' | 'FRIENDS';
    friendRequestId?: string;
    canMessage: boolean;
    conversationId?: string;
    isBlocked: boolean;
  };
}

export function serializeAvatarUrl(avatarPath?: string | null): string | null {
  if (!avatarPath) return null;
  if (avatarPath.startsWith('http://') || avatarPath.startsWith('https://')) return avatarPath;
  return storage.getPublicUrl(env.SUPABASE_PUBLIC_BUCKET, avatarPath);
}

export function serializePrivateUser(user: any): UserPrivateDTO {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    email: user.email,
    bio: user.bio,
    avatarUrl: serializeAvatarUrl(user.avatarPath),
    city: user.city,
    country: user.country,
    locationVisibility: user.locationVisibility,
    currentReadingTitle: user.currentReadingTitle,
    currentReadingAuthor: user.currentReadingAuthor,
    interests: (user.interests || []).map((ui: any) => ({
      id: ui.genre?.id || ui.genreId,
      slug: ui.genre?.slug,
      name: ui.genre?.name,
    })),
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

export function serializePublicUser(
  user: any,
  viewerId?: string | null,
  options?: {
    relationshipState?: 'NONE' | 'OUTGOING_PENDING' | 'INCOMING_PENDING' | 'FRIENDS';
    friendRequestId?: string;
    canMessage?: boolean;
    conversationId?: string;
    isBlocked?: boolean;
    counts?: { activeListings: number; collection: number; friends: number };
  }
): UserPublicDTO {
  const isMe = viewerId === user.id;
  const showLocation = isMe || user.locationVisibility === LocationVisibility.PUBLIC;

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    bio: user.bio,
    avatarUrl: serializeAvatarUrl(user.avatarPath),
    city: showLocation ? user.city : null,
    country: showLocation ? user.country : null,
    currentReadingTitle: user.currentReadingTitle,
    currentReadingAuthor: user.currentReadingAuthor,
    interests: (user.interests || []).map((ui: any) => ({
      id: ui.genre?.id || ui.genreId,
      slug: ui.genre?.slug,
      name: ui.genre?.name,
    })),
    isMe,
    ...(options?.counts && { counts: options.counts }),
    ...(viewerId && {
      viewer: {
        relationshipState: options?.relationshipState || 'NONE',
        ...(options?.friendRequestId && { friendRequestId: options.friendRequestId }),
        canMessage: !!options?.canMessage,
        ...(options?.conversationId && { conversationId: options.conversationId }),
        isBlocked: !!options?.isBlocked,
      },
    }),
  };
}
