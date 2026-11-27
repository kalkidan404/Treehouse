import { Request, Response, NextFunction } from 'express';
import * as userService from '../services/user.service.js';
import * as accountService from '../services/account.service.js';
import * as collectionService from '../services/collection.service.js';
import * as listingService from '../services/listing.service.js';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../lib/errors.js';
import { serializeListingSummary } from '../serializers/listing.serializer.js';
import { serializeClubSummary } from '../serializers/club.serializer.js';
import { serializeFriendship } from '../serializers/friendship.serializer.js';
import { ClubVisibility, ClubMemberStatus, UserStatus } from '@prisma/client';
import { isBlockedBetween } from '../policies/block.policy.js';

export async function getMe(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const profile = await userService.getOwnProfile(userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Profile retrieved successfully.',
      data: profile,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateMe(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const updated = await userService.updateProfile(userId, req.body);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Profile updated successfully.',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

export async function uploadAvatar(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    if (!req.file) {
      throw new ApiError(400, 'NO_FILE', 'No image file uploaded.');
    }

    const avatarUrl = await userService.uploadAvatar(userId, req.file.buffer);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Profile photo updated.',
      data: { avatarUrl },
    });
  } catch (err) {
    next(err);
  }
}

export async function removeAvatar(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    await userService.removeAvatar(userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Profile photo removed.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { password } = req.body;

    await accountService.deleteAccount(userId, password);

    res.clearCookie('refreshToken', { path: '/api/v1/auth' });

    res.json({
      statusCode: 200,
      success: true,
      message: 'Account successfully deleted and anonymized.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function listReaders(req: Request, res: Response, next: NextFunction) {
  try {
    const viewerId = req.user?.id || null;
    const { q, genre, country, cursor, limit } = req.query as any;

    const result = await userService.listReaders(
      { q, genre, country, cursor, limit },
      viewerId
    );

    res.json({
      statusCode: 200,
      success: true,
      message: 'Readers retrieved successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyListings(req: Request, res: Response, next: NextFunction) {
  try {
    const listings = await listingService.getMyShelf(req.user!.id);

    res.json({
      statusCode: 200,
      success: true,
      message: 'My Shelf retrieved successfully.',
      data: listings,
    });
  } catch (err) {
    next(err);
  }
}

export async function getPublicProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const viewerId = req.user?.id || null;
    const { username } = req.params;

    const profile = await userService.getPublicProfile(username, viewerId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Public profile retrieved.',
      data: profile,
    });
  } catch (err) {
    next(err);
  }
}

export async function getUserListings(req: Request, res: Response, next: NextFunction) {
  try {
    const viewerId = req.user?.id || null;
    const { username } = req.params;

    const user = await prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, status: true },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    }

    if (viewerId && (await isBlockedBetween(viewerId, user.id))) {
      throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    }

    const listings = await prisma.listing.findMany({
      where: {
        ownerId: user.id,
        deletedAt: null,
        hiddenAt: null,
        images: { some: {} },
      },
      include: {
        owner: { select: { id: true, username: true, displayName: true, city: true, country: true, locationVisibility: true, avatarPath: true } },
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        methods: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      statusCode: 200,
      success: true,
      message: 'Listings retrieved successfully.',
      data: listings.map(serializeListingSummary),
    });
  } catch (err) {
    next(err);
  }
}

export async function getUserCollection(req: Request, res: Response, next: NextFunction) {
  try {
    const viewerId = req.user?.id || null;
    const { username } = req.params;

    const user = await prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, status: true },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    }

    if (viewerId && (await isBlockedBetween(viewerId, user.id))) {
      throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    }

    const collection = await collectionService.getUserCollection(user.id);

    res.json({
      statusCode: 200,
      success: true,
      message: 'User collection retrieved.',
      data: collection,
    });
  } catch (err) {
    next(err);
  }
}

export async function getUserFriends(req: Request, res: Response, next: NextFunction) {
  try {
    const viewerId = req.user?.id || null;
    const { username } = req.params;

    const user = await prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, status: true },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    }

    if (viewerId && (await isBlockedBetween(viewerId, user.id))) {
      throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    }

    const friendships = await prisma.friendship.findMany({
      where: {
        OR: [
          { userLowId: user.id, userHigh: { is: { status: UserStatus.ACTIVE } } },
          { userHighId: user.id, userLow: { is: { status: UserStatus.ACTIVE } } },
        ],
      },
      include: {
        userLow: { select: { id: true, username: true, displayName: true, avatarPath: true } },
        userHigh: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      statusCode: 200,
      success: true,
      message: 'Friends retrieved successfully.',
      data: friendships.map((f) => serializeFriendship(f, user.id)),
    });
  } catch (err) {
    next(err);
  }
}

export async function getUserClubs(req: Request, res: Response, next: NextFunction) {
  try {
    const viewerId = req.user?.id || null;
    const { username } = req.params;

    const user = await prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, status: true },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    }

    if (viewerId && (await isBlockedBetween(viewerId, user.id))) {
      throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    }

    // A viewer can only see PUBLIC clubs, or PRIVATE clubs where the viewer is also an active member
    const memberships = await prisma.clubMember.findMany({
      where: {
        userId: user.id,
        status: ClubMemberStatus.ACTIVE,
        leftAt: null,
        club: {
          OR: [
            { visibility: ClubVisibility.PUBLIC },
            ...(viewerId
              ? [
                  {
                    visibility: ClubVisibility.PRIVATE,
                    members: { some: { userId: viewerId, status: ClubMemberStatus.ACTIVE, leftAt: null } },
                  },
                ]
              : []),
          ],
        },
      },
      include: {
        club: {
          include: {
            genres: { include: { genre: true } },
            _count: { select: { members: { where: { status: ClubMemberStatus.ACTIVE, leftAt: null } } } },
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });

    res.json({
      statusCode: 200,
      success: true,
      message: 'Clubs retrieved successfully.',
      data: memberships.map((m) => serializeClubSummary(m.club)),
    });
  } catch (err) {
    next(err);
  }
}
