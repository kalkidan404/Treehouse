import { prisma } from '../lib/prisma.js';
import { withTransaction, lockRow } from '../lib/tx.js';
import { ApiError } from '../lib/errors.js';
import { notify } from './notification.service.js';
import { serializeAvatarUrl } from '../serializers/user.serializer.js';
import { serializeImageUrl } from '../serializers/listing.serializer.js';
import { storage } from '../lib/storage.js';
import { env } from '../config/env.js';
import {
  ClubMemberStatus,
  ClubRole,
  ClubVisibility,
  InvitationStatus,
  NotificationType,
  Prisma,
} from '@prisma/client';
import { isBlockedBetween } from '../policies/block.policy.js';
import { joinUserToConversation } from '../realtime/rooms.js';

const INVITATION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

async function expirePendingInvitation(
  tx: Prisma.TransactionClient,
  invitation: { id: string; status: InvitationStatus; expiresAt: Date }
): Promise<boolean> {
  if (invitation.status === InvitationStatus.EXPIRED) return true;
  if (invitation.status !== InvitationStatus.PENDING || invitation.expiresAt > new Date()) return false;

  await tx.clubInvitation.update({
    where: { id: invitation.id },
    data: { status: InvitationStatus.EXPIRED, respondedAt: new Date() },
  });
  return true;
}

export interface ClubInvitationDTO {
  id: string;
  club: {
    id: string;
    name: string;
    description: string;
    coverUrl: string | null;
  } | null;
  inviter: {
    id: string;
    username: string;
    displayName: string;
  };
  invitee?: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  status: InvitationStatus;
  expiresAt: string;
  isExpired: boolean;
  createdAt: string;
}

export interface ClubInvitationPreviewDTO {
  club: {
    name: string;
    description: string;
  };
  inviter: {
    id: string;
    username: string;
    displayName: string;
  };
  expiresAt: string;
}

export async function getClubInvitationPreview(
  invitationId: string,
  inviteeId: string
): Promise<ClubInvitationPreviewDTO> {
  const invitation = await prisma.clubInvitation.findFirst({
    where: {
      id: invitationId,
      inviteeId,
      status: InvitationStatus.PENDING,
      expiresAt: { gt: new Date() },
    },
    select: {
      expiresAt: true,
      club: { select: { name: true, description: true } },
      inviter: { select: { id: true, username: true, displayName: true } },
    },
  });

  if (!invitation) {
    throw new ApiError(404, 'NOT_FOUND', 'Invitation not found.');
  }

  return {
    club: {
      name: invitation.club.name,
      description: invitation.club.description,
    },
    inviter: invitation.inviter,
    expiresAt: invitation.expiresAt.toISOString(),
  };
}

export async function inviteUserToClub(
  ownerId: string,
  clubId: string,
  inviteeId: string
): Promise<ClubInvitationDTO> {
  const invitation = await withTransaction(async (tx, ctx) => {
    await lockRow(tx, 'BookClub', clubId);

    const club = await tx.bookClub.findUnique({
      where: { id: clubId },
      include: {
        members: {
          where: {
            userId: ownerId,
            role: ClubRole.OWNER,
            status: ClubMemberStatus.ACTIVE,
            leftAt: null,
          },
        },
      },
    });

    if (!club || club.members.length === 0) {
      throw new ApiError(404, 'NOT_FOUND', 'Club not found or caller is not owner.');
    }

    const invitee = await tx.user.findUnique({
      where: { id: inviteeId },
      select: { id: true, status: true },
    });

    if (!invitee || invitee.status !== 'ACTIVE') {
      throw new ApiError(404, 'NOT_FOUND', 'Reader not found.');
    }

    if (await isBlockedBetween(ownerId, inviteeId, tx)) {
      throw new ApiError(403, 'BLOCKED', 'Cannot invite a blocked reader.');
    }

    const existingMember = await tx.clubMember.findFirst({
      where: { clubId, userId: inviteeId, status: ClubMemberStatus.ACTIVE, leftAt: null },
      select: { id: true },
    });

    if (existingMember) {
      throw new ApiError(409, 'ALREADY_MEMBER', 'This user is already a member of the club.');
    }

    const pendingInvitations = await tx.clubInvitation.findMany({
      where: { clubId, inviteeId, status: InvitationStatus.PENDING },
      select: { id: true, expiresAt: true },
    });
    const now = new Date();
    if (pendingInvitations.some((pending) => pending.expiresAt > now)) {
      throw new ApiError(409, 'DUPLICATE_PENDING', 'An invitation has already been sent to this reader.');
    }
    if (pendingInvitations.length > 0) {
      await tx.clubInvitation.updateMany({
        where: { id: { in: pendingInvitations.map((pending) => pending.id) }, status: InvitationStatus.PENDING },
        data: { status: InvitationStatus.EXPIRED, respondedAt: now },
      });
    }

    const expiresAt = new Date(now.getTime() + INVITATION_LIFETIME_MS);
    const created = await tx.clubInvitation.create({
      data: {
        clubId,
        inviterId: ownerId,
        inviteeId,
        expiresAt,
        status: InvitationStatus.PENDING,
      },
      include: {
        club: true,
        inviter: { select: { id: true, username: true, displayName: true } },
        invitee: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      },
    });

    await notify(tx, ctx, {
      recipientId: inviteeId,
      type: NotificationType.CLUB_INVITATION_RECEIVED,
      actorId: ownerId,
      clubId,
      clubInvitationId: created.id,
    });

    return created;
  });

  return {
    id: invitation.id,
    club: {
      id: invitation.club.id,
      name: invitation.club.name,
      description: invitation.club.description,
      coverUrl: invitation.club.coverPath ? serializeImageUrl(invitation.club.coverPath) : null,
    },
    inviter: invitation.inviter,
    invitee: {
      id: invitation.invitee.id,
      username: invitation.invitee.username,
      displayName: invitation.invitee.displayName,
      avatarUrl: serializeAvatarUrl(invitation.invitee.avatarPath),
    },
    status: invitation.status,
    expiresAt: invitation.expiresAt.toISOString(),
    isExpired: false,
    createdAt: invitation.createdAt.toISOString(),
  };
}

export async function listClubPendingInvitations(
  ownerId: string,
  clubId: string
): Promise<ClubInvitationDTO[]> {
  const membership = await prisma.clubMember.findFirst({
    where: { clubId, userId: ownerId, status: ClubMemberStatus.ACTIVE, leftAt: null },
  });

  if (!membership || membership.role !== ClubRole.OWNER) {
    throw new ApiError(404, 'NOT_FOUND', 'Club not found or caller is not owner.');
  }

  const invitations = await prisma.clubInvitation.findMany({
    where: { clubId, status: InvitationStatus.PENDING },
    include: {
      club: true,
      inviter: { select: { id: true, username: true, displayName: true } },
      invitee: { select: { id: true, username: true, displayName: true, avatarPath: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return invitations.map((inv) => ({
    id: inv.id,
    club: {
      id: inv.club.id,
      name: inv.club.name,
      description: inv.club.description,
      coverUrl: inv.club.coverPath ? serializeImageUrl(inv.club.coverPath) : null,
    },
    inviter: inv.inviter,
    invitee: {
      id: inv.invitee.id,
      username: inv.invitee.username,
      displayName: inv.invitee.displayName,
      avatarUrl: serializeAvatarUrl(inv.invitee.avatarPath),
    },
    status: inv.status,
    expiresAt: inv.expiresAt.toISOString(),
    isExpired: inv.expiresAt < new Date(),
    createdAt: inv.createdAt.toISOString(),
  }));
}

export async function listMyInvitations(inviteeId: string): Promise<ClubInvitationDTO[]> {
  const invitations = await prisma.clubInvitation.findMany({
    where: { inviteeId },
    include: {
      club: true,
      inviter: { select: { id: true, username: true, displayName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  const list: ClubInvitationDTO[] = [];
  for (const inv of invitations) {
    const isExpired = inv.expiresAt < new Date();
    const canViewClub = inv.club.visibility !== ClubVisibility.PRIVATE ||
      (inv.status === InvitationStatus.PENDING && !isExpired);
    let coverUrl: string | null = null;
    if (canViewClub && inv.club.visibility === ClubVisibility.PUBLIC && inv.club.coverPath) {
      coverUrl = serializeImageUrl(inv.club.coverPath);
    }

    list.push({
      id: inv.id,
      club: canViewClub ? {
        id: inv.club.id,
        name: inv.club.name,
        description: inv.club.description,
        coverUrl,
      } : null,
      inviter: inv.inviter,
      status: isExpired && inv.status === InvitationStatus.PENDING ? InvitationStatus.EXPIRED : inv.status,
      expiresAt: inv.expiresAt.toISOString(),
      isExpired,
      createdAt: inv.createdAt.toISOString(),
    });
  }

  return list;
}

export async function acceptClubInvitation(
  invitationId: string,
  inviteeId: string
): Promise<{ clubId: string; conversationId: string }> {
  let clubId = '';
  let conversationId = '';

  const expired = await withTransaction(async (tx, ctx) => {
    await lockRow(tx, 'ClubInvitation', invitationId);

    const inv = await tx.clubInvitation.findUnique({
      where: { id: invitationId },
      include: {
        club: { include: { conversation: { select: { id: true } } } },
      },
    });

    if (!inv || inv.inviteeId !== inviteeId) {
      throw new ApiError(404, 'NOT_FOUND', 'Invitation not found.');
    }

    if (inv.status !== InvitationStatus.PENDING && inv.status !== InvitationStatus.EXPIRED) {
      throw new ApiError(409, 'NOT_PENDING', 'Invitation is no longer pending.');
    }
    if (await expirePendingInvitation(tx, inv)) {
      return true;
    }

    clubId = inv.clubId;

    await lockRow(tx, 'BookClub', inv.clubId);
    const activeMembership = await tx.clubMember.findFirst({
      where: {
        clubId: inv.clubId,
        userId: inviteeId,
        status: ClubMemberStatus.ACTIVE,
        leftAt: null,
      },
      select: { id: true },
    });
    if (activeMembership) {
      throw new ApiError(409, 'ALREADY_MEMBER', 'You are already a member of this club.');
    }

    await tx.clubInvitation.update({
      where: { id: invitationId },
      data: { status: InvitationStatus.ACCEPTED, respondedAt: new Date() },
    });

    await tx.clubMember.create({
      data: {
        clubId: inv.clubId,
        userId: inviteeId,
        role: ClubRole.MEMBER,
        status: ClubMemberStatus.ACTIVE,
      },
    });

    if (inv.club.conversation) {
      conversationId = inv.club.conversation.id;
      await tx.conversationMember.upsert({
        where: { conversationId_userId: { conversationId: inv.club.conversation.id, userId: inviteeId } },
        create: { conversationId: inv.club.conversation.id, userId: inviteeId },
        update: { leftAt: null, joinedAt: new Date() },
      });

      ctx.afterCommit(() => {
        joinUserToConversation(inviteeId, inv.club.conversation!.id);
      });
    }

    await notify(tx, ctx, {
      recipientId: inv.inviterId,
      type: NotificationType.CLUB_INVITATION_ACCEPTED,
      actorId: inviteeId,
      clubId: inv.clubId,
      clubInvitationId: inv.id,
    });

    return false;
  });

  if (expired) {
    throw new ApiError(410, 'INVITATION_EXPIRED', 'This invitation has expired.');
  }

  return { clubId, conversationId };
}

export async function declineClubInvitation(invitationId: string, inviteeId: string): Promise<void> {
  const expired = await withTransaction(async (tx, ctx) => {
    await lockRow(tx, 'ClubInvitation', invitationId);

    const inv = await tx.clubInvitation.findUnique({
      where: { id: invitationId },
    });

    if (!inv || inv.inviteeId !== inviteeId) {
      throw new ApiError(404, 'NOT_FOUND', 'Invitation not found.');
    }

    if (inv.status !== InvitationStatus.PENDING && inv.status !== InvitationStatus.EXPIRED) {
      throw new ApiError(409, 'NOT_PENDING', 'Invitation is no longer pending.');
    }

    if (await expirePendingInvitation(tx, inv)) return true;

    await tx.clubInvitation.update({
      where: { id: invitationId },
      data: { status: InvitationStatus.DECLINED, respondedAt: new Date() },
    });

    await notify(tx, ctx, {
      recipientId: inv.inviterId,
      type: NotificationType.CLUB_INVITATION_DECLINED,
      actorId: inviteeId,
      clubId: inv.clubId,
      clubInvitationId: inv.id,
    });

    return false;
  });

  if (expired) {
    throw new ApiError(410, 'INVITATION_EXPIRED', 'This invitation has expired.');
  }
}

export async function cancelClubInvitation(invitationId: string, senderId: string): Promise<void> {
  const expired = await withTransaction(async (tx) => {
    await lockRow(tx, 'ClubInvitation', invitationId);

    const inv = await tx.clubInvitation.findUnique({
      where: { id: invitationId },
    });

    if (!inv || inv.inviterId !== senderId) {
      throw new ApiError(404, 'NOT_FOUND', 'Invitation not found or caller is not its sender.');
    }

    if (inv.status !== InvitationStatus.PENDING && inv.status !== InvitationStatus.EXPIRED) {
      throw new ApiError(409, 'NOT_PENDING', 'Invitation is no longer pending.');
    }

    if (await expirePendingInvitation(tx, inv)) return true;

    await tx.clubInvitation.update({
      where: { id: invitationId },
      data: { status: InvitationStatus.CANCELLED, respondedAt: new Date() },
    });

    return false;
  });

  if (expired) {
    throw new ApiError(410, 'INVITATION_EXPIRED', 'This invitation has expired.');
  }
}
