import { prisma } from '../lib/prisma.js';
import { withTransaction, lockRow } from '../lib/tx.js';
import { ApiError } from '../lib/errors.js';
import { notify } from './notification.service.js';
import { serializeAvatarUrl } from '../serializers/user.serializer.js';
import {
  ClubMemberStatus,
  ClubRole,
  ClubVisibility,
  JoinRequestStatus,
  MembershipPolicy,
  NotificationType,
} from '@prisma/client';
import { isBlockedBetween } from '../policies/block.policy.js';
import { joinUserToConversation } from '../realtime/rooms.js';

export interface ClubJoinRequestDTO {
  id: string;
  clubId: string;
  clubName?: string;
  requester: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  status: JoinRequestStatus;
  createdAt: string;
}

export async function createJoinRequest(clubId: string, requesterId: string): Promise<ClubJoinRequestDTO> {
  const joinRequest = await withTransaction(async (tx, ctx) => {
    await lockRow(tx, 'BookClub', clubId);

    const club = await tx.bookClub.findUnique({
      where: { id: clubId },
      include: {
        members: { where: { role: ClubRole.OWNER, status: ClubMemberStatus.ACTIVE, leftAt: null } },
      },
    });

    if (!club || club.visibility === ClubVisibility.PRIVATE) {
      throw new ApiError(404, 'NOT_FOUND', 'Club not found.');
    }

    if (club.membershipPolicy !== MembershipPolicy.APPROVAL_REQUIRED) {
      throw new ApiError(409, 'POLICY_MISMATCH', 'This club is open to join immediately.');
    }

    const owner = club.members[0];
    if (owner && (await isBlockedBetween(requesterId, owner.userId, tx))) {
      throw new ApiError(403, 'BLOCKED', 'Cannot request to join this club.');
    }

    const existingMember = await tx.clubMember.findFirst({
      where: { clubId, userId: requesterId, status: ClubMemberStatus.ACTIVE, leftAt: null },
      select: { id: true },
    });

    if (existingMember) {
      throw new ApiError(409, 'ALREADY_MEMBER', 'You are already a member of this club.');
    }

    const existingPending = await tx.clubJoinRequest.findFirst({
      where: { clubId, requesterId, status: JoinRequestStatus.PENDING },
      select: { id: true },
    });

    if (existingPending) {
      throw new ApiError(409, 'DUPLICATE_PENDING', 'You already have a pending join request for this club.');
    }

    const created = await tx.clubJoinRequest.create({
      data: {
        clubId,
        requesterId,
        status: JoinRequestStatus.PENDING,
      },
      include: {
        club: { select: { name: true } },
        requester: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });

    if (owner) {
      await notify(tx, ctx, {
        recipientId: owner.userId,
        type: NotificationType.CLUB_JOIN_REQUEST_RECEIVED,
        actorId: requesterId,
        clubId,
        clubJoinRequestId: created.id,
      });
    }

    return created;
  });

  return {
    id: joinRequest.id,
    clubId: joinRequest.clubId,
    clubName: joinRequest.club.name,
    requester: {
      id: joinRequest.requester.id,
      username: joinRequest.requester.username,
      displayName: joinRequest.requester.displayName,
      avatarUrl: serializeAvatarUrl(joinRequest.requester.avatarPath),
    },
    status: joinRequest.status,
    createdAt: joinRequest.createdAt.toISOString(),
  };
}

export async function listMyJoinRequests(requesterId: string): Promise<ClubJoinRequestDTO[]> {
  const requests = await prisma.clubJoinRequest.findMany({
    where: { requesterId },
    include: {
      club: { select: { name: true } },
      requester: { select: { id: true, username: true, displayName: true, avatarPath: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return requests.map((r) => ({
    id: r.id,
    clubId: r.clubId,
    clubName: r.club.name,
    requester: {
      id: r.requester.id,
      username: r.requester.username,
      displayName: r.requester.displayName,
      avatarUrl: serializeAvatarUrl(r.requester.avatarPath),
    },
    status: r.status,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function cancelJoinRequest(requestId: string, requesterId: string): Promise<void> {
  await withTransaction(async (tx) => {
    await lockRow(tx, 'ClubJoinRequest', requestId);
    const req = await tx.clubJoinRequest.findUnique({ where: { id: requestId } });

    if (!req || req.requesterId !== requesterId) {
      throw new ApiError(404, 'NOT_FOUND', 'Join request not found.');
    }

    if (req.status !== JoinRequestStatus.PENDING) {
      throw new ApiError(409, 'NOT_PENDING', 'Request is no longer pending.');
    }

    await tx.clubJoinRequest.update({
      where: { id: requestId },
      data: { status: JoinRequestStatus.CANCELLED, respondedAt: new Date() },
    });
  });
}

export async function listClubJoinRequests(ownerId: string, clubId: string): Promise<ClubJoinRequestDTO[]> {
  const membership = await prisma.clubMember.findFirst({
    where: { clubId, userId: ownerId, status: ClubMemberStatus.ACTIVE, leftAt: null },
  });

  if (!membership || membership.role !== ClubRole.OWNER) {
    throw new ApiError(404, 'NOT_FOUND', 'Club not found or caller is not owner.');
  }

  const requests = await prisma.clubJoinRequest.findMany({
    where: { clubId, status: JoinRequestStatus.PENDING },
    include: {
      club: { select: { name: true } },
      requester: { select: { id: true, username: true, displayName: true, avatarPath: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return requests.map((r) => ({
    id: r.id,
    clubId: r.clubId,
    clubName: r.club.name,
    requester: {
      id: r.requester.id,
      username: r.requester.username,
      displayName: r.requester.displayName,
      avatarUrl: serializeAvatarUrl(r.requester.avatarPath),
    },
    status: r.status,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function approveJoinRequest(
  requestId: string,
  ownerId: string
): Promise<{ clubId: string; conversationId: string }> {
  let clubId = '';
  let conversationId = '';

  await withTransaction(async (tx, ctx) => {
    await lockRow(tx, 'ClubJoinRequest', requestId);

    const req = await tx.clubJoinRequest.findUnique({
      where: { id: requestId },
      include: {
        club: {
          include: {
            conversation: { select: { id: true } },
            members: { where: { userId: ownerId, role: ClubRole.OWNER, status: ClubMemberStatus.ACTIVE, leftAt: null } },
          },
        },
      },
    });

    if (!req || req.club.members.length === 0) {
      throw new ApiError(404, 'NOT_FOUND', 'Request not found or caller is not owner.');
    }

    if (req.status !== JoinRequestStatus.PENDING) {
      throw new ApiError(409, 'NOT_PENDING', 'Request is no longer pending.');
    }

    clubId = req.clubId;

    await lockRow(tx, 'BookClub', req.clubId);
    const activeMembership = await tx.clubMember.findFirst({
      where: {
        clubId: req.clubId,
        userId: req.requesterId,
        status: ClubMemberStatus.ACTIVE,
        leftAt: null,
      },
      select: { id: true },
    });
    if (activeMembership) {
      throw new ApiError(409, 'ALREADY_MEMBER', 'The requester is already a member of this club.');
    }

    await tx.clubJoinRequest.update({
      where: { id: requestId },
      data: { status: JoinRequestStatus.APPROVED, respondedAt: new Date() },
    });

    await tx.clubMember.create({
      data: {
        clubId: req.clubId,
        userId: req.requesterId,
        role: ClubRole.MEMBER,
        status: ClubMemberStatus.ACTIVE,
      },
    });

    if (req.club.conversation) {
      conversationId = req.club.conversation.id;
      await tx.conversationMember.upsert({
        where: { conversationId_userId: { conversationId: req.club.conversation.id, userId: req.requesterId } },
        create: { conversationId: req.club.conversation.id, userId: req.requesterId },
        update: { leftAt: null, joinedAt: new Date() },
      });

      ctx.afterCommit(() => {
        joinUserToConversation(req.requesterId, req.club.conversation!.id);
      });
    }

    await notify(tx, ctx, {
      recipientId: req.requesterId,
      type: NotificationType.CLUB_JOIN_REQUEST_APPROVED,
      actorId: ownerId,
      clubId: req.clubId,
      clubJoinRequestId: req.id,
    });
  });

  return { clubId, conversationId };
}

export async function rejectJoinRequest(requestId: string, ownerId: string): Promise<void> {
  await withTransaction(async (tx, ctx) => {
    await lockRow(tx, 'ClubJoinRequest', requestId);

    const req = await tx.clubJoinRequest.findUnique({
      where: { id: requestId },
      include: {
        club: {
          include: {
            members: { where: { userId: ownerId, role: ClubRole.OWNER, status: ClubMemberStatus.ACTIVE, leftAt: null } },
          },
        },
      },
    });

    if (!req || req.club.members.length === 0) {
      throw new ApiError(404, 'NOT_FOUND', 'Request not found or caller is not owner.');
    }

    if (req.status !== JoinRequestStatus.PENDING) {
      throw new ApiError(409, 'NOT_PENDING', 'Request is no longer pending.');
    }

    await tx.clubJoinRequest.update({
      where: { id: requestId },
      data: { status: JoinRequestStatus.REJECTED, respondedAt: new Date() },
    });

    await notify(tx, ctx, {
      recipientId: req.requesterId,
      type: NotificationType.CLUB_JOIN_REQUEST_REJECTED,
      actorId: ownerId,
      clubId: req.clubId,
      clubJoinRequestId: req.id,
    });
  });
}
