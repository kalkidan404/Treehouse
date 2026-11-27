import { prisma } from '../lib/prisma.js';
import { withTransaction } from '../lib/tx.js';
import { ApiError } from '../lib/errors.js';
import { serializeAvatarUrl } from '../serializers/user.serializer.js';
import { RequestStatus, InvitationStatus, JoinRequestStatus } from '@prisma/client';

export interface BlockedUserDTO {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  blockedAt: string;
}

export async function blockUser(blockerId: string, blockedId: string): Promise<void> {
  if (blockerId === blockedId) {
    throw new ApiError(400, 'SELF_BLOCK', 'You cannot block yourself.');
  }

  const target = await prisma.user.findUnique({
    where: { id: blockedId },
    select: { id: true },
  });

  if (!target) {
    throw new ApiError(404, 'NOT_FOUND', 'User not found.');
  }

  await withTransaction(async (tx) => {
    await tx.block.upsert({
      where: {
        blockerId_blockedId: {
          blockerId,
          blockedId,
        },
      },
      create: { blockerId, blockedId },
      update: {},
    });

    // Cancel pending book requests between the pair
    await tx.bookRequest.updateMany({
      where: {
        status: RequestStatus.PENDING,
        OR: [
          { requesterId: blockerId, ownerId: blockedId },
          { requesterId: blockedId, ownerId: blockerId },
        ],
      },
      data: { status: RequestStatus.CANCELLED, respondedAt: new Date() },
    });

    // Cancel pending friendship requests between the pair
    await tx.friendshipRequest.updateMany({
      where: {
        status: RequestStatus.PENDING,
        OR: [
          { senderId: blockerId, recipientId: blockedId },
          { senderId: blockedId, recipientId: blockerId },
        ],
      },
      data: { status: RequestStatus.CANCELLED, respondedAt: new Date() },
    });

    // Cancel pending club invitations between the pair
    await tx.clubInvitation.updateMany({
      where: {
        status: InvitationStatus.PENDING,
        OR: [
          { inviterId: blockerId, inviteeId: blockedId },
          { inviterId: blockedId, inviteeId: blockerId },
        ],
      },
      data: { status: InvitationStatus.CANCELLED, respondedAt: new Date() },
    });
  });
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  await prisma.block.deleteMany({
    where: {
      blockerId,
      blockedId,
    },
  });
}

export async function listBlockedUsers(blockerId: string): Promise<BlockedUserDTO[]> {
  const blocks = await prisma.block.findMany({
    where: { blockerId },
    include: {
      blocked: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarPath: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return blocks.map((b) => ({
    id: b.blocked.id,
    username: b.blocked.username,
    displayName: b.blocked.displayName,
    avatarUrl: serializeAvatarUrl(b.blocked.avatarPath),
    blockedAt: b.createdAt.toISOString(),
  }));
}
