import { prisma } from '../lib/prisma.js';
import { lockRow, withTransaction } from '../lib/tx.js';
import { ApiError } from '../lib/errors.js';
import { serializeAvatarUrl } from '../serializers/user.serializer.js';
import {
  ClubMemberStatus,
  ClubRole,
  ClubVisibility,
  MembershipPolicy,
  Prisma,
} from '@prisma/client';
import { isBlockedBetween } from '../policies/block.policy.js';
import { joinUserToConversation, revokeUserFromConversation } from '../realtime/rooms.js';

export interface ClubMemberDTO {
  id: string;
  role: ClubRole;
  joinedAt: string;
  user: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
}

type ActiveOwnerMembership = { id: string; userId: string };
type MembershipClub = { id: string; conversation: { id: string } | null };

async function lockMembershipClub(
  tx: Prisma.TransactionClient,
  clubId: string
): Promise<MembershipClub> {
  await lockRow(tx, 'BookClub', clubId);
  const club = await tx.bookClub.findUnique({
    where: { id: clubId },
    select: { id: true, conversation: { select: { id: true } } },
  });
  if (!club) {
    throw new ApiError(404, 'NOT_FOUND', 'Club not found.');
  }
  return club;
}

async function getActiveOwners(tx: Prisma.TransactionClient, clubId: string): Promise<ActiveOwnerMembership[]> {
  return tx.clubMember.findMany({
    where: {
      clubId,
      role: ClubRole.OWNER,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
    },
    select: { id: true, userId: true },
  });
}

function assertExactlyOneOwner(owners: ActiveOwnerMembership[]): ActiveOwnerMembership {
  if (owners.length !== 1) {
    throw new ApiError(409, 'OWNER_INTEGRITY', 'The club must have exactly one active owner.');
  }
  return owners[0]!;
}

async function lockMembershipRows(tx: Prisma.TransactionClient, membershipIds: string[]): Promise<void> {
  for (const id of [...new Set(membershipIds)].sort()) {
    await lockRow(tx, 'ClubMember', id);
  }
}

async function requireActiveConversationMembership(
  tx: Prisma.TransactionClient,
  club: MembershipClub,
  userId: string
): Promise<void> {
  if (!club.conversation) return;
  const membership = await tx.conversationMember.findUnique({
    where: {
      conversationId_userId: {
        conversationId: club.conversation.id,
        userId,
      },
    },
    select: { leftAt: true },
  });
  if (!membership || membership.leftAt) {
    throw new ApiError(409, 'MEMBERSHIP_SYNC_FAILED', 'Active club members must have active conversation access.');
  }
}

async function deactivateConversationMembership(
  tx: Prisma.TransactionClient,
  ctx: { afterCommit: (hook: () => void | Promise<void>) => void },
  club: MembershipClub,
  userId: string,
  leftAt: Date
): Promise<void> {
  if (!club.conversation) return;

  const result = await tx.conversationMember.updateMany({
    where: { conversationId: club.conversation.id, userId, leftAt: null },
    data: { leftAt },
  });
  if (result.count !== 1) {
    throw new ApiError(409, 'MEMBERSHIP_SYNC_FAILED', 'Active club members must have active conversation access.');
  }

  ctx.afterCommit(() => {
    revokeUserFromConversation(userId, club.conversation!.id);
  });
}

export async function joinOpenClub(clubId: string, userId: string): Promise<void> {
  await withTransaction(async (tx, ctx) => {
    await lockRow(tx, 'BookClub', clubId);
    const club = await tx.bookClub.findUnique({
      where: { id: clubId },
      include: {
        conversation: { select: { id: true } },
        members: { where: { role: ClubRole.OWNER, status: ClubMemberStatus.ACTIVE, leftAt: null } },
      },
    });

    if (!club || club.visibility === ClubVisibility.PRIVATE) {
      throw new ApiError(404, 'NOT_FOUND', 'Club not found.');
    }

    if (club.membershipPolicy !== MembershipPolicy.OPEN) {
      throw new ApiError(409, 'POLICY_MISMATCH', 'This club requires owner approval to join.');
    }

    const owner = club.members[0];
    if (owner && (await isBlockedBetween(userId, owner.userId, tx))) {
      throw new ApiError(403, 'BLOCKED', 'Cannot join this club.');
    }

    const activeMembership = await tx.clubMember.findFirst({
      where: { clubId, userId, status: ClubMemberStatus.ACTIVE, leftAt: null },
      select: { id: true },
    });
    if (activeMembership) {
      throw new ApiError(409, 'ALREADY_MEMBER', 'You are already a member of this club.');
    }

    await tx.clubMember.create({
      data: {
        clubId,
        userId,
        role: ClubRole.MEMBER,
        status: ClubMemberStatus.ACTIVE,
      },
    });

    if (club.conversation) {
      await tx.conversationMember.upsert({
        where: {
          conversationId_userId: {
            conversationId: club.conversation.id,
            userId,
          },
        },
        create: {
          conversationId: club.conversation.id,
          userId,
        },
        update: {
          leftAt: null,
          joinedAt: new Date(),
        },
      });

      ctx.afterCommit(() => {
        joinUserToConversation(userId, club.conversation!.id);
      });
    }
  });
}

export async function listClubMembers(clubId: string, viewerId: string): Promise<ClubMemberDTO[]> {
  const viewerMembership = await prisma.clubMember.findFirst({
    where: { clubId, userId: viewerId, status: ClubMemberStatus.ACTIVE, leftAt: null },
  });

  if (!viewerMembership || viewerMembership.status !== ClubMemberStatus.ACTIVE) {
    throw new ApiError(404, 'NOT_FOUND', 'Member list is only visible to active club members.');
  }

  const members = await prisma.clubMember.findMany({
    where: {
      clubId,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
    },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarPath: true,
        },
      },
    },
    orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
  });

  return members.map((m) => ({
    id: m.id,
    role: m.role,
    joinedAt: m.joinedAt.toISOString(),
    user: {
      id: m.user.id,
      username: m.user.username,
      displayName: m.user.displayName,
      avatarUrl: serializeAvatarUrl(m.user.avatarPath),
    },
  }));
}

export async function leaveClub(clubId: string, userId: string): Promise<void> {
  await withTransaction(async (tx, ctx) => {
    const club = await lockMembershipClub(tx, clubId);
    const initialOwners = await getActiveOwners(tx, clubId);
    const initialOwner = assertExactlyOneOwner(initialOwners);
    const initialMembership = await tx.clubMember.findFirst({
      where: { clubId, userId, status: ClubMemberStatus.ACTIVE, leftAt: null },
      select: { id: true },
    });
    if (!initialMembership) {
      throw new ApiError(404, 'NOT_FOUND', 'You are not an active member of this club.');
    }

    await lockMembershipRows(tx, [...initialOwners.map((owner) => owner.id), initialMembership.id]);

    const owner = assertExactlyOneOwner(await getActiveOwners(tx, clubId));
    if (owner.userId !== initialOwner.userId) {
      throw new ApiError(409, 'OWNER_INTEGRITY', 'Club ownership changed while processing the request.');
    }
    const membership = await tx.clubMember.findFirst({
      where: {
        id: initialMembership.id,
        clubId,
        userId,
        status: ClubMemberStatus.ACTIVE,
        leftAt: null,
      },
    });
    if (!membership) {
      throw new ApiError(404, 'NOT_FOUND', 'You are not an active member of this club.');
    }

    if (membership.role === ClubRole.OWNER) {
      throw new ApiError(
        409,
        'OWNER_MUST_TRANSFER',
        'The club owner cannot leave without transferring ownership or deleting the club.'
      );
    }

    const leftAt = new Date();
    await tx.clubMember.update({
      where: { id: membership.id },
      data: { status: ClubMemberStatus.LEFT, leftAt },
    });
    await deactivateConversationMembership(tx, ctx, club, userId, leftAt);
    assertExactlyOneOwner(await getActiveOwners(tx, clubId));
  });
}

export async function removeMember(
  ownerId: string,
  clubId: string,
  targetUserId: string
): Promise<void> {
  await withTransaction(async (tx, ctx) => {
    const club = await lockMembershipClub(tx, clubId);
    const initialOwner = assertExactlyOneOwner(await getActiveOwners(tx, clubId));
    if (initialOwner.userId !== ownerId) {
      throw new ApiError(404, 'NOT_FOUND', 'Only the active club owner can remove members.');
    }
    if (ownerId === targetUserId) {
      throw new ApiError(400, 'SELF_REMOVE', 'Cannot remove yourself as owner.');
    }

    const initialTarget = await tx.clubMember.findFirst({
      where: { clubId, userId: targetUserId, status: ClubMemberStatus.ACTIVE, leftAt: null },
      select: { id: true, role: true },
    });
    if (!initialTarget) {
      throw new ApiError(404, 'NOT_FOUND', 'Target member not found in this club.');
    }
    if (initialTarget.role === ClubRole.OWNER) {
      throw new ApiError(409, 'OWNER_MUST_TRANSFER', 'Transfer ownership before removing the club owner.');
    }

    await lockMembershipRows(tx, [initialOwner.id, initialTarget.id]);

    const owner = assertExactlyOneOwner(await getActiveOwners(tx, clubId));
    if (owner.userId !== ownerId) {
      throw new ApiError(404, 'NOT_FOUND', 'Only the active club owner can remove members.');
    }
    const targetMembership = await tx.clubMember.findFirst({
      where: {
        id: initialTarget.id,
        clubId,
        userId: targetUserId,
        status: ClubMemberStatus.ACTIVE,
        leftAt: null,
      },
    });
    if (!targetMembership) {
      throw new ApiError(404, 'NOT_FOUND', 'Target member not found in this club.');
    }
    if (targetMembership.role === ClubRole.OWNER) {
      throw new ApiError(409, 'OWNER_MUST_TRANSFER', 'Transfer ownership before removing the club owner.');
    }

    const leftAt = new Date();
    await tx.clubMember.update({
      where: { id: targetMembership.id },
      data: { status: ClubMemberStatus.REMOVED, leftAt },
    });
    await deactivateConversationMembership(tx, ctx, club, targetUserId, leftAt);
    assertExactlyOneOwner(await getActiveOwners(tx, clubId));
  });
}

export async function transferOwnership(
  ownerId: string,
  clubId: string,
  newOwnerId: string
): Promise<void> {
  await withTransaction(async (tx) => {
    const club = await lockMembershipClub(tx, clubId);
    const initialOwner = assertExactlyOneOwner(await getActiveOwners(tx, clubId));
    if (initialOwner.userId !== ownerId) {
      throw new ApiError(404, 'NOT_FOUND', 'Only the active club owner can transfer ownership.');
    }
    if (ownerId === newOwnerId) {
      throw new ApiError(400, 'SELF_TRANSFER', 'You are already the owner of this club.');
    }

    const initialTarget = await tx.clubMember.findFirst({
      where: {
        clubId,
        userId: newOwnerId,
        role: ClubRole.MEMBER,
        status: ClubMemberStatus.ACTIVE,
        leftAt: null,
      },
      select: { id: true },
    });
    if (!initialTarget) {
      throw new ApiError(
        400,
        'TARGET_NOT_MEMBER',
        'Ownership can only be transferred to an active club member.'
      );
    }

    await lockMembershipRows(tx, [initialOwner.id, initialTarget.id]);

    const owner = assertExactlyOneOwner(await getActiveOwners(tx, clubId));
    if (owner.userId !== ownerId) {
      throw new ApiError(404, 'NOT_FOUND', 'Only the active club owner can transfer ownership.');
    }
    const targetMembership = await tx.clubMember.findFirst({
      where: {
        id: initialTarget.id,
        clubId,
        userId: newOwnerId,
        role: ClubRole.MEMBER,
        status: ClubMemberStatus.ACTIVE,
        leftAt: null,
      },
    });
    if (!targetMembership) {
      throw new ApiError(
        400,
        'TARGET_NOT_MEMBER',
        'Ownership can only be transferred to an active club member.'
      );
    }

    await requireActiveConversationMembership(tx, club, ownerId);
    await requireActiveConversationMembership(tx, club, newOwnerId);

    await tx.clubMember.update({
      where: { id: owner.id },
      data: { role: ClubRole.MEMBER },
    });
    await tx.clubMember.update({
      where: { id: targetMembership.id },
      data: { role: ClubRole.OWNER },
    });

    const transferredOwner = assertExactlyOneOwner(await getActiveOwners(tx, clubId));
    if (transferredOwner.userId !== newOwnerId) {
      throw new ApiError(409, 'OWNER_INTEGRITY', 'Ownership transfer did not establish a single active owner.');
    }
  });
}
