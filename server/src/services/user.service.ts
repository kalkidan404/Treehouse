import { prisma } from '../lib/prisma.js';
import { withTransaction } from '../lib/tx.js';
import { ApiError } from '../lib/errors.js';
import { storage } from '../lib/storage.js';
import { processAvatarImage } from '../lib/images.js';
import { env } from '../config/env.js';
import { isBlockedBetween, getBlockedUserIds } from '../policies/block.policy.js';
import { getRelationship, getRelationships } from './friendship.service.js';
import {
  serializePrivateUser,
  serializePublicUser,
  UserPrivateDTO,
  UserPublicDTO,
} from '../serializers/user.serializer.js';
import { LocationVisibility, UserStatus, Prisma } from '@prisma/client';
import { decodeCursor, encodeCursor } from '../lib/cursor.js';
import { isEligibleForPrivateConversation } from '../policies/conversation.policy.js';

export async function getOwnProfile(userId: string): Promise<UserPrivateDTO> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      interests: { include: { genre: true } },
    },
  });

  if (!user || user.status !== UserStatus.ACTIVE) {
    throw new ApiError(404, 'NOT_FOUND', 'User not found.');
  }

  return serializePrivateUser(user);
}

export async function updateProfile(
  userId: string,
  input: {
    displayName?: string;
    bio?: string | null;
    city?: string | null;
    country?: string | null;
    locationVisibility?: LocationVisibility;
    interestIds?: number[];
    currentlyReading?: { title: string; author: string } | null;
  }
): Promise<UserPrivateDTO> {
  const updated = await withTransaction(async (tx) => {
    // If interestIds provided, verify and replace
    if (input.interestIds !== undefined) {
      await tx.userInterest.deleteMany({ where: { userId } });
      if (input.interestIds.length > 0) {
        await tx.userInterest.createMany({
          data: input.interestIds.map((genreId) => ({
            userId,
            genreId,
          })),
        });
      }
    }

    const city = input.city !== undefined ? (input.city ? input.city.trim() : null) : undefined;
    const cityNormalized = city ? city.toLowerCase().trim() : city === null ? null : undefined;

    return await tx.user.update({
      where: { id: userId },
      data: {
        ...(input.displayName && { displayName: input.displayName.trim() }),
        ...(input.bio !== undefined && { bio: input.bio ? input.bio.trim() : null }),
        ...(city !== undefined && { city }),
        ...(cityNormalized !== undefined && { cityNormalized }),
        ...(input.country !== undefined && { country: input.country }),
        ...(input.locationVisibility && { locationVisibility: input.locationVisibility }),
        ...(input.currentlyReading !== undefined && {
          currentReadingTitle: input.currentlyReading?.title?.trim() || null,
          currentReadingAuthor: input.currentlyReading?.author?.trim() || null,
        }),
      },
      include: {
        interests: { include: { genre: true } },
      },
    });
  });

  return serializePrivateUser(updated);
}

export async function uploadAvatar(userId: string, buffer: Buffer): Promise<string> {
  const processedWebp = await processAvatarImage(buffer);
  const objectPath = `avatars/${userId}-${Date.now()}.webp`;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarPath: true },
  });

  await storage.upload(env.SUPABASE_PUBLIC_BUCKET, objectPath, processedWebp, 'image/webp');

  await prisma.user.update({
    where: { id: userId },
    data: { avatarPath: objectPath },
  });

  // Delete old avatar if present
  if (user?.avatarPath) {
    await storage.delete(env.SUPABASE_PUBLIC_BUCKET, user.avatarPath);
  }

  return storage.getPublicUrl(env.SUPABASE_PUBLIC_BUCKET, objectPath);
}

export async function removeAvatar(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarPath: true },
  });

  if (user?.avatarPath) {
    await storage.delete(env.SUPABASE_PUBLIC_BUCKET, user.avatarPath);
    await prisma.user.update({
      where: { id: userId },
      data: { avatarPath: null },
    });
  }
}

export async function getPublicProfile(username: string, viewerId?: string | null): Promise<UserPublicDTO> {
  const cleanUsername = username.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { username: cleanUsername },
    select: {
      id: true,
      username: true,
      displayName: true,
      status: true,
      bio: true,
      avatarPath: true,
      city: true,
      country: true,
      locationVisibility: true,
      currentReadingTitle: true,
      currentReadingAuthor: true,
      interests: {
        select: {
          genre: {
            select: { id: true, slug: true, name: true },
          },
        },
      },
    },
  });

  if (!user || user.status !== UserStatus.ACTIVE) {
    throw new ApiError(404, 'NOT_FOUND', 'User profile not found.');
  }

  // Block check
  if (viewerId && (await isBlockedBetween(viewerId, user.id))) {
    throw new ApiError(404, 'NOT_FOUND', 'User profile not found.');
  }

  let relationshipState: 'NONE' | 'OUTGOING_PENDING' | 'INCOMING_PENDING' | 'FRIENDS' = 'NONE';
  let friendRequestId: string | undefined;
  let canMessage = false;
  let conversationId: string | undefined;

  if (viewerId && viewerId !== user.id) {
    const relationship = await getRelationship(viewerId, user.id);
    relationshipState = relationship.relationship;
    friendRequestId = relationship.friendRequestId;

    const lowId = viewerId < user.id ? viewerId : user.id;
    const highId = viewerId < user.id ? user.id : viewerId;

    // 2. Messaging eligibility
    canMessage = await isEligibleForPrivateConversation(viewerId, user.id);

    // Look for existing private conversation
    const pairKey = `${lowId}:${highId}`;
    const conv = await prisma.conversation.findUnique({
      where: { pairKey },
      select: { id: true },
    });
    if (conv) {
      conversationId = conv.id;
    }
  }

  if (!viewerId) {
    return serializePublicUser(user);
  }

  // Compute counts
  const [activeListings, collectionCount, friendsLowCount, friendsHighCount] = await Promise.all([
    prisma.listing.count({
      where: {
        ownerId: user.id,
        deletedAt: null,
        hiddenAt: null,
        images: { some: {} },
      },
    }),
    prisma.collectionItem.count({ where: { userId: user.id } }),
    prisma.friendship.count({ where: { userLowId: user.id } }),
    prisma.friendship.count({ where: { userHighId: user.id } }),
  ]);

  return serializePublicUser(user, viewerId, {
    relationshipState,
    friendRequestId,
    canMessage,
    conversationId,
    counts: {
      activeListings,
      collection: collectionCount,
      friends: friendsLowCount + friendsHighCount,
    },
  });
}

export async function listReaders(
  options: {
    q?: string;
    genre?: string;
    country?: string;
    cursor?: string;
    limit?: number;
  },
  viewerId?: string | null
): Promise<{ items: UserPublicDTO[]; nextCursor: string | null }> {
  const requestedLimit = options.limit ?? 24;
  if (!Number.isInteger(requestedLimit)) {
    throw new ApiError(400, 'INVALID_PAGINATION', 'Reader page size must be an integer.');
  }
  const limit = Math.min(Math.max(requestedLimit, 1), 50);
  const decoded = decodeCursor(options.cursor);
  if (
    options.cursor !== undefined &&
    (!decoded || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(decoded.id))
  ) {
    throw new ApiError(400, 'INVALID_CURSOR', 'The reader cursor is invalid.');
  }

  const blockedUserIds = viewerId ? await getBlockedUserIds(viewerId) : [];
  const excludedUserIds = [...blockedUserIds, ...(viewerId ? [viewerId] : [])];
  const filters: Prisma.UserWhereInput[] = [];
  const query = options.q?.trim();
  if (query) {
    filters.push({
      OR: [
        { username: { contains: query.toLowerCase(), mode: 'insensitive' } },
        { displayName: { contains: query, mode: 'insensitive' } },
      ],
    });
  }
  if (decoded) {
    filters.push({
      OR: [
        { createdAt: { lt: decoded.createdAt } },
        { createdAt: decoded.createdAt, id: { lt: decoded.id } },
      ],
    });
  }

  const where: Prisma.UserWhereInput = {
    status: UserStatus.ACTIVE,
    ...(excludedUserIds.length > 0 && { id: { notIn: excludedUserIds } }),
    ...(options.country && {
      country: options.country.toUpperCase(),
      locationVisibility: LocationVisibility.PUBLIC,
    }),
    ...(options.genre && {
      interests: {
        some: {
          genre: {
            slug: options.genre.toLowerCase(),
          },
        },
      },
    }),
    ...(filters.length > 0 && { AND: filters }),
  };

  const users = await prisma.user.findMany({
    where,
    take: limit + 1,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: {
      id: true,
      username: true,
      displayName: true,
      bio: true,
      avatarPath: true,
      city: true,
      country: true,
      locationVisibility: true,
      currentReadingTitle: true,
      currentReadingAuthor: true,
      createdAt: true,
      interests: {
        select: {
          genre: {
            select: { id: true, slug: true, name: true },
          },
        },
      },
    },
  });

  const hasMore = users.length > limit;
  const items = hasMore ? users.slice(0, limit) : users;
  const lastItem = items[items.length - 1];
  const nextCursor = hasMore && lastItem ? encodeCursor(lastItem.createdAt, lastItem.id) : null;
  const relationships = viewerId
    ? await getRelationships(viewerId, items.map((reader) => reader.id))
    : undefined;

  return {
    items: items.map((reader) => {
      const relationship = relationships?.get(reader.id);
      return serializePublicUser(
        reader,
        viewerId,
        viewerId
          ? {
              relationshipState: relationship?.relationship ?? 'NONE',
              friendRequestId: relationship?.friendRequestId,
              canMessage: false,
              isBlocked: false,
            }
          : undefined
      );
    }),
    nextCursor,
  };
}
