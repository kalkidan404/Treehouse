import { randomUUID } from 'node:crypto';
import { prisma } from '../lib/prisma.js';
import { withTransaction, lockRow } from '../lib/tx.js';
import { ApiError } from '../lib/errors.js';
import { storage } from '../lib/storage.js';
import { processClubCoverImage } from '../lib/images.js';
import { env } from '../config/env.js';
import { notify } from './notification.service.js';
import {
  ClubDetailDTO,
  ClubSummaryDTO,
  serializeClubDetail,
  serializeClubSummary,
} from '../serializers/club.serializer.js';
import {
  ClubMemberStatus,
  ClubRole,
  ClubVisibility,
  ConversationType,
  JoinRequestStatus,
  MembershipPolicy,
  NotificationType,
  Prisma,
} from '@prisma/client';
import { decodeCursor, encodeCursor } from '../lib/cursor.js';
import { joinUserToConversation } from '../realtime/rooms.js';

const clubDetailInclude = {
  creator: { select: { id: true, username: true, displayName: true } },
  genres: { include: { genre: true } },
  conversation: { select: { id: true } },
  _count: { select: { members: { where: { status: ClubMemberStatus.ACTIVE, leftAt: null } } } },
} satisfies Prisma.BookClubInclude;

type ClubWithDetails = Prisma.BookClubGetPayload<{ include: typeof clubDetailInclude }>;

export async function createClub(
  creatorId: string,
  input: {
    name: string;
    description: string;
    visibility: ClubVisibility;
    membershipPolicy?: MembershipPolicy | null;
    genreIds?: number[];
  }
): Promise<ClubDetailDTO> {
  if (
    input.visibility === ClubVisibility.PRIVATE &&
    input.membershipPolicy !== undefined &&
    input.membershipPolicy !== null
  ) {
    throw new ApiError(400, 'INVALID_MEMBERSHIP_POLICY', 'Private clubs must not have a membership policy.');
  }
  if (input.visibility === ClubVisibility.PUBLIC && input.membershipPolicy === null) {
    throw new ApiError(400, 'INVALID_MEMBERSHIP_POLICY', 'Public clubs must have a membership policy.');
  }

  const policy =
    input.visibility === ClubVisibility.PUBLIC
      ? input.membershipPolicy ?? MembershipPolicy.APPROVAL_REQUIRED
      : null;

  const club = await withTransaction(async (tx, ctx) => {
    const createdClub = await tx.bookClub.create({
      data: {
        name: input.name.trim(),
        description: input.description.trim(),
        visibility: input.visibility,
        membershipPolicy: policy,
        creatorId,
      },
    });

    if (input.genreIds && input.genreIds.length > 0) {
      await tx.clubGenre.createMany({
        data: input.genreIds.map((genreId) => ({
          clubId: createdClub.id,
          genreId,
        })),
      });
    }

    // Creator is the first active OWNER
    await tx.clubMember.create({
      data: {
        clubId: createdClub.id,
        userId: creatorId,
        role: ClubRole.OWNER,
        status: ClubMemberStatus.ACTIVE,
        leftAt: null,
      },
    });

    // Create attached Club conversation
    const conversation = await tx.conversation.create({
      data: {
        type: ConversationType.CLUB,
        clubId: createdClub.id,
      },
    });

    await tx.conversationMember.create({
      data: {
        conversationId: conversation.id,
        userId: creatorId,
      },
    });

    ctx.afterCommit(() => {
      joinUserToConversation(creatorId, conversation.id);
    });

    const club = await tx.bookClub.findUnique({
      where: { id: createdClub.id },
      include: {
        creator: { select: { id: true, username: true, displayName: true } },
        genres: { include: { genre: true } },
        conversation: { select: { id: true } },
        _count: { select: { members: { where: { status: ClubMemberStatus.ACTIVE, leftAt: null } } } },
      },
    });
    if (!club) {
      throw new ApiError(500, 'CLUB_CREATE_FAILED', 'The created club could not be loaded.');
    }
    return club;
  });

  return serializeClubDetail(club, {
    isMember: true,
    role: ClubRole.OWNER,
    conversationId: club.conversation?.id,
  });
}

export async function listPublicClubs(
  options: {
    q?: string;
    genre?: string;
    cursor?: string;
    limit?: number;
  }
): Promise<{ items: ClubSummaryDTO[]; nextCursor: string | null }> {
  const limit = options.limit || 24;
  const decoded = decodeCursor(options.cursor);

  const where: Prisma.BookClubWhereInput = {
    visibility: ClubVisibility.PUBLIC, // Strictly public only!
    ...(options.genre && {
      genres: {
        some: {
          genre: {
            slug: options.genre.toLowerCase(),
          },
        },
      },
    }),
    ...(options.q && {
      name: { contains: options.q, mode: 'insensitive' },
    }),
    ...(decoded && {
      OR: [
        { createdAt: { lt: decoded.createdAt } },
        { createdAt: decoded.createdAt, id: { lt: decoded.id } },
      ],
    }),
  };

  const clubs = await prisma.bookClub.findMany({
    where,
    take: limit + 1,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: {
      genres: { include: { genre: true } },
      _count: { select: { members: { where: { status: ClubMemberStatus.ACTIVE, leftAt: null } } } },
    },
  });

  const hasMore = clubs.length > limit;
  const items = hasMore ? clubs.slice(0, limit) : clubs;
  const lastItem = items[items.length - 1];
  const nextCursor = hasMore && lastItem ? encodeCursor(lastItem.createdAt, lastItem.id) : null;

  return {
    items: items.map((c) => serializeClubSummary(c)),
    nextCursor,
  };
}

export async function listMyClubs(userId: string): Promise<ClubSummaryDTO[]> {
  const memberships = await prisma.clubMember.findMany({
    where: {
      userId,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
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

  const summaries: ClubSummaryDTO[] = [];
  for (const m of memberships) {
    let coverSignedUrl: string | null = null;
    if (m.club.visibility === ClubVisibility.PRIVATE && m.club.coverPath) {
      coverSignedUrl = await storage.createSignedUrl(env.SUPABASE_PRIVATE_BUCKET, m.club.coverPath, 600);
    }
    summaries.push(
      serializeClubSummary(m.club, {
        coverSignedUrl,
        myRole: m.role,
      })
    );
  }

  return summaries;
}

export async function getClubDetail(clubId: string, viewerId?: string | null): Promise<ClubDetailDTO> {
  const club = await prisma.bookClub.findUnique({
    where: { id: clubId },
    include: {
      creator: { select: { id: true, username: true, displayName: true } },
      genres: { include: { genre: true } },
      conversation: { select: { id: true } },
      _count: { select: { members: { where: { status: ClubMemberStatus.ACTIVE, leftAt: null } } } },
    },
  });

  if (!club) {
    throw new ApiError(404, 'NOT_FOUND', 'Club not found.');
  }

  let membership = null;
  let pendingJoinRequest = null;
  let pendingInvitation = null;

  if (viewerId) {
    membership = await prisma.clubMember.findFirst({
      where: { clubId, userId: viewerId, status: ClubMemberStatus.ACTIVE, leftAt: null },
    });

    if (!membership || membership.status !== ClubMemberStatus.ACTIVE) {
      pendingJoinRequest = await prisma.clubJoinRequest.findFirst({
        where: { clubId, requesterId: viewerId, status: JoinRequestStatus.PENDING },
        select: { id: true },
      });
      pendingInvitation = await prisma.clubInvitation.findFirst({
        where: { clubId, inviteeId: viewerId, status: 'PENDING' },
        select: { id: true },
      });
    }
  }

  const isMember = membership?.status === ClubMemberStatus.ACTIVE;

  // Private club rule: if not active member, return 404 (even for pending invitee on direct detail route per 9.5)
  if (club.visibility === ClubVisibility.PRIVATE && !isMember) {
    throw new ApiError(404, 'NOT_FOUND', 'Club not found.');
  }

  let coverSignedUrl: string | null = null;
  if (club.visibility === ClubVisibility.PRIVATE && club.coverPath && isMember) {
    coverSignedUrl = await storage.createSignedUrl(env.SUPABASE_PRIVATE_BUCKET, club.coverPath, 600);
  }

  return serializeClubDetail(club, {
    isMember,
    role: membership?.role || null,
    conversationId: isMember ? club.conversation?.id : null,
    coverSignedUrl,
    pendingJoinRequest,
    pendingInvitation,
  });
}

export async function updateClub(
  ownerId: string,
  clubId: string,
  patch: {
    name?: string;
    description?: string;
    visibility?: ClubVisibility;
    membershipPolicy?: MembershipPolicy | null;
    genreIds?: number[];
  }
): Promise<ClubDetailDTO> {
  const stagedCover: { current: { bucket: string; path: string } | null } = { current: null };
  let updatedClub: ClubWithDetails;

  try {
    updatedClub = await withTransaction(async (tx, ctx) => {
      await lockRow(tx, 'BookClub', clubId);

      const membership = await tx.clubMember.findFirst({
        where: { clubId, userId: ownerId, status: ClubMemberStatus.ACTIVE, leftAt: null },
      });
      if (!membership || membership.role !== ClubRole.OWNER) {
        throw new ApiError(404, 'NOT_FOUND', 'Club not found or caller is not owner.');
      }

      const club = await tx.bookClub.findUnique({
        where: { id: clubId },
        include: clubDetailInclude,
      });
      if (!club) {
        throw new ApiError(404, 'NOT_FOUND', 'Club not found.');
      }

      const willBePrivate =
        patch.visibility !== undefined
          ? patch.visibility === ClubVisibility.PRIVATE
          : club.visibility === ClubVisibility.PRIVATE;
      if (willBePrivate && patch.membershipPolicy != null) {
        throw new ApiError(400, 'INVALID_MEMBERSHIP_POLICY', 'Private clubs must not have a membership policy.');
      }

      const newPolicy = willBePrivate
        ? null
        : patch.membershipPolicy !== undefined
          ? patch.membershipPolicy ?? MembershipPolicy.APPROVAL_REQUIRED
          : club.membershipPolicy ?? MembershipPolicy.APPROVAL_REQUIRED;
      const isTransitioningToPrivate =
        club.visibility === ClubVisibility.PUBLIC && willBePrivate;
      const isTransitioningToPublic =
        club.visibility === ClubVisibility.PRIVATE && !willBePrivate;
      const oldCoverBucket =
        club.visibility === ClubVisibility.PUBLIC
          ? env.SUPABASE_PUBLIC_BUCKET
          : env.SUPABASE_PRIVATE_BUCKET;
      const newCoverBucket = willBePrivate
        ? env.SUPABASE_PRIVATE_BUCKET
        : env.SUPABASE_PUBLIC_BUCKET;
      let newCoverPath = club.coverPath;

      if (
        (isTransitioningToPrivate || isTransitioningToPublic) &&
        club.coverPath
      ) {
        const targetPath = `covers/${clubId}/${randomUUID()}.webp`;
        stagedCover.current = { bucket: newCoverBucket, path: targetPath };
        const oldCoverPath = club.coverPath;
        await storage.copy(oldCoverBucket, oldCoverPath, newCoverBucket, targetPath);
        newCoverPath = targetPath;
        ctx.afterCommit(() => storage.remove(oldCoverBucket, oldCoverPath));
      }

      const currentGenreIds = club.genres
        .map((genre: { genreId: number }) => genre.genreId)
        .sort((a: number, b: number) => a - b);
      const requestedGenreIds = patch.genreIds ? [...patch.genreIds].sort((a, b) => a - b) : [];
      const genreIdsChanged =
        patch.genreIds !== undefined &&
        (requestedGenreIds.length !== currentGenreIds.length ||
          requestedGenreIds.some((id, index) => id !== currentGenreIds[index]));
      const name = patch.name?.trim();
      const description = patch.description?.trim();
      const hasClubChanges =
        (name !== undefined && name !== club.name) ||
        (description !== undefined && description !== club.description) ||
        (patch.visibility !== undefined && patch.visibility !== club.visibility) ||
        newPolicy !== club.membershipPolicy ||
        newCoverPath !== club.coverPath ||
        genreIdsChanged;

      if (!hasClubChanges) {
        return club;
      }

      if (patch.genreIds !== undefined && genreIdsChanged) {
        await tx.clubGenre.deleteMany({ where: { clubId } });
        if (patch.genreIds.length > 0) {
          await tx.clubGenre.createMany({
            data: patch.genreIds.map((genreId) => ({ clubId, genreId })),
          });
        }
      }

      if (isTransitioningToPrivate) {
        const pendingRequests = await tx.clubJoinRequest.findMany({
          where: { clubId, status: JoinRequestStatus.PENDING },
        });

        for (const request of pendingRequests) {
          await tx.clubJoinRequest.update({
            where: { id: request.id },
            data: { status: JoinRequestStatus.CANCELLED, respondedAt: new Date() },
          });

          await notify(tx, ctx, {
            recipientId: request.requesterId,
            type: NotificationType.CLUB_JOIN_REQUEST_CANCELLED,
            actorId: ownerId,
            clubId,
            clubJoinRequestId: request.id,
          });
        }
      }

      return tx.bookClub.update({
        where: { id: clubId },
        data: {
          ...(name !== undefined && { name }),
          ...(description !== undefined && { description }),
          ...(patch.visibility !== undefined && { visibility: patch.visibility }),
          membershipPolicy: newPolicy,
          coverPath: newCoverPath,
        },
        include: clubDetailInclude,
      });
    });
  } catch (error) {
    if (stagedCover.current) {
      try {
        await storage.remove(stagedCover.current.bucket, stagedCover.current.path);
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          'Club update failed and its staged cover image could not be removed.'
        );
      }
    }
    throw error;
  }

  return serializeClubDetail(updatedClub, {
    isMember: true,
    role: ClubRole.OWNER,
    conversationId: updatedClub.conversation?.id,
  });
}

export async function deleteClub(ownerId: string, clubId: string): Promise<void> {
  const membership = await prisma.clubMember.findFirst({
    where: { clubId, userId: ownerId, status: ClubMemberStatus.ACTIVE, leftAt: null },
  });

  if (!membership || membership.role !== ClubRole.OWNER) {
    throw new ApiError(404, 'NOT_FOUND', 'Club not found or caller is not owner.');
  }

  const club = await prisma.bookClub.findUnique({
    where: { id: clubId },
    select: { coverPath: true, visibility: true },
  });

  await prisma.bookClub.delete({
    where: { id: clubId },
  });

  if (club?.coverPath) {
    const bucket =
      club.visibility === ClubVisibility.PUBLIC
        ? env.SUPABASE_PUBLIC_BUCKET
        : env.SUPABASE_PRIVATE_BUCKET;
    await storage.delete(bucket, club.coverPath);
  }
}

export async function uploadClubCover(
  ownerId: string,
  clubId: string,
  buffer: Buffer
): Promise<string> {
  const uploadedObject: { current: { bucket: string; path: string } | null } = { current: null };
  let savedCover: { bucket: string; path: string; visibility: ClubVisibility };

  try {
    savedCover = await withTransaction(async (tx, ctx) => {
      await lockRow(tx, 'BookClub', clubId);
      const membership = await tx.clubMember.findFirst({
        where: { clubId, userId: ownerId, status: ClubMemberStatus.ACTIVE, leftAt: null },
      });
      if (!membership || membership.role !== ClubRole.OWNER) {
        throw new ApiError(404, 'NOT_FOUND', 'Club not found or caller is not owner.');
      }

      const club = await tx.bookClub.findUnique({
        where: { id: clubId },
        select: { visibility: true, coverPath: true },
      });
      if (!club) {
        throw new ApiError(404, 'NOT_FOUND', 'Club not found.');
      }

      const bucket =
        club.visibility === ClubVisibility.PUBLIC
          ? env.SUPABASE_PUBLIC_BUCKET
          : env.SUPABASE_PRIVATE_BUCKET;
      const objectPath = `covers/${clubId}/${randomUUID()}.webp`;
      const processedWebp = await processClubCoverImage(buffer);
      uploadedObject.current = { bucket, path: objectPath };
      await storage.upload(bucket, objectPath, processedWebp, 'image/webp');

      await tx.bookClub.update({
        where: { id: clubId },
        data: { coverPath: objectPath },
      });
      if (club.coverPath) {
        const previousCoverPath = club.coverPath;
        ctx.afterCommit(() => storage.remove(bucket, previousCoverPath));
      }

      return { bucket, path: objectPath, visibility: club.visibility };
    });
  } catch (error) {
    if (uploadedObject.current) {
      try {
        await storage.remove(uploadedObject.current.bucket, uploadedObject.current.path);
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          'Club cover update failed and its uploaded image could not be removed.'
        );
      }
    }
    throw error;
  }

  if (savedCover.visibility === ClubVisibility.PUBLIC) {
    return storage.getPublicUrl(savedCover.bucket, savedCover.path);
  } else {
    return await storage.createSignedUrl(savedCover.bucket, savedCover.path, 600);
  }
}

export async function removeClubCover(ownerId: string, clubId: string): Promise<void> {
  await withTransaction(async (tx, ctx) => {
    await lockRow(tx, 'BookClub', clubId);
    const membership = await tx.clubMember.findFirst({
      where: { clubId, userId: ownerId, status: ClubMemberStatus.ACTIVE, leftAt: null },
    });
    if (!membership || membership.role !== ClubRole.OWNER) {
      throw new ApiError(404, 'NOT_FOUND', 'Club not found or caller is not owner.');
    }

    const club = await tx.bookClub.findUnique({
      where: { id: clubId },
      select: { visibility: true, coverPath: true },
    });
    if (!club) {
      throw new ApiError(404, 'NOT_FOUND', 'Club not found.');
    }
    if (!club.coverPath) return;

    const bucket =
      club.visibility === ClubVisibility.PUBLIC
        ? env.SUPABASE_PUBLIC_BUCKET
        : env.SUPABASE_PRIVATE_BUCKET;
    await tx.bookClub.update({
      where: { id: clubId },
      data: { coverPath: null },
    });
    const coverPath = club.coverPath;
    ctx.afterCommit(() => storage.remove(bucket, coverPath));
  });
}
