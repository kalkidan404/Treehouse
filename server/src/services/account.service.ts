import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma.js';
import { withTransaction } from '../lib/tx.js';
import { ApiError } from '../lib/errors.js';
import { storage } from '../lib/storage.js';
import { env } from '../config/env.js';
import { revokeUserFromAllConversations } from '../realtime/rooms.js';
import {
  ClubMemberStatus,
  ClubRole,
  RequestStatus,
  InvitationStatus,
  JoinRequestStatus,
  UserStatus,
} from '@prisma/client';

export async function deleteAccount(userId: string, passwordConfirm: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      clubMemberships: {
        where: { role: ClubRole.OWNER, status: ClubMemberStatus.ACTIVE, leftAt: null },
        include: {
          club: {
            include: {
              members: {
                where: { status: ClubMemberStatus.ACTIVE, leftAt: null, userId: { not: userId } },
                orderBy: { joinedAt: 'asc' },
              },
            },
          },
        },
      },
    },
  });

  if (!user || user.status !== UserStatus.ACTIVE) {
    throw new ApiError(404, 'NOT_FOUND', 'User not found.');
  }

  const passwordValid = await bcrypt.compare(passwordConfirm, user.passwordHash);
  if (!passwordValid) {
    throw new ApiError(403, 'INVALID_CREDENTIALS', 'Incorrect password.');
  }

  const oldAvatarPath = user.avatarPath;

  await withTransaction(async (tx, ctx) => {
    // 1. Transfer or delete owned clubs (A-16)
    for (const membership of user.clubMemberships) {
      const club = membership.club;
      const successor = club.members[0];

      if (successor) {
        // Transfer ownership to longest-standing active member
        await tx.clubMember.update({
          where: { id: successor.id },
          data: { role: ClubRole.OWNER },
        });
        await tx.clubMember.update({
          where: { id: membership.id },
          data: { status: ClubMemberStatus.LEFT, leftAt: new Date() },
        });
      } else {
        // No other active members -> delete club (cascades)
        await tx.bookClub.delete({
          where: { id: club.id },
        });
      }
    }

    // 2. Mark remaining club memberships as LEFT
    await tx.clubMember.updateMany({
      where: { userId, status: ClubMemberStatus.ACTIVE, leftAt: null },
      data: { status: ClubMemberStatus.LEFT, leftAt: new Date() },
    });

    // Mark conversation memberships as left and revoke their active sockets after commit.
    const activeConversationMemberships = await tx.conversationMember.findMany({
      where: { userId, leftAt: null },
      select: { conversationId: true },
    });
    await tx.conversationMember.updateMany({
      where: { userId, leftAt: null },
      data: { leftAt: new Date() },
    });
    if (activeConversationMemberships.length > 0) {
      ctx.afterCommit(() => revokeUserFromAllConversations(userId));
    }

    // 3. Cancel pending book requests (as requester or owner)
    await tx.bookRequest.updateMany({
      where: {
        status: RequestStatus.PENDING,
        OR: [{ requesterId: userId }, { ownerId: userId }],
      },
      data: { status: RequestStatus.CANCELLED, respondedAt: new Date() },
    });

    // 4. Cancel pending friendship requests
    await tx.friendshipRequest.updateMany({
      where: {
        status: RequestStatus.PENDING,
        OR: [{ senderId: userId }, { recipientId: userId }],
      },
      data: { status: RequestStatus.CANCELLED, respondedAt: new Date() },
    });

    // 5. Cancel pending club invitations and join requests
    await tx.clubInvitation.updateMany({
      where: {
        status: InvitationStatus.PENDING,
        OR: [{ inviterId: userId }, { inviteeId: userId }],
      },
      data: { status: InvitationStatus.CANCELLED, respondedAt: new Date() },
    });

    await tx.clubJoinRequest.updateMany({
      where: {
        requesterId: userId,
        status: JoinRequestStatus.PENDING,
      },
      data: { status: JoinRequestStatus.CANCELLED, respondedAt: new Date() },
    });

    // 6. Soft-delete listings and purge their photos and descriptions
    const listings = await tx.listing.findMany({
      where: { ownerId: userId, deletedAt: null },
      select: { id: true },
    });

    for (const l of listings) {
      await tx.listingImage.deleteMany({ where: { listingId: l.id } });
      await tx.listing.update({
        where: { id: l.id },
        data: {
          deletedAt: new Date(),
          description: null,
          hiddenAt: new Date(),
        },
      });
    }

    // 7. Delete collection, interests, tokens, notifications, blocks, friendships
    await tx.collectionItem.deleteMany({ where: { userId } });
    await tx.userInterest.deleteMany({ where: { userId } });
    await tx.refreshToken.deleteMany({ where: { userId } });
    await tx.passwordResetToken.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { recipientId: userId } });
    await tx.block.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } });
    await tx.friendship.deleteMany({ where: { OR: [{ userLowId: userId }, { userHighId: userId }] } });

    // 8. Anonymize User record
    await tx.user.update({
      where: { id: userId },
      data: {
        email: `deleted+${userId}@invalid.treehouse`,
        username: `deleted-${userId.substring(0, 8)}`,
        displayName: 'Deleted user',
        bio: null,
        avatarPath: null,
        city: null,
        cityNormalized: null,
        country: null,
        currentReadingTitle: null,
        currentReadingAuthor: null,
        passwordHash: 'deleted-account-unusable-hash',
        status: UserStatus.DELETED,
        deletedAt: new Date(),
      },
    });
  });

  // Storage cleanup after commit
  if (oldAvatarPath) {
    await storage.delete(env.SUPABASE_PUBLIC_BUCKET, oldAvatarPath);
  }
}
