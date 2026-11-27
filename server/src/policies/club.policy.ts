import { ClubVisibility, ClubRole, ClubMemberStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export type ClubViewMode = 'hidden' | 'preview' | 'member';

export async function getClubViewMode(
  clubId: string,
  visibility: ClubVisibility,
  viewerId?: string | null
): Promise<{ mode: ClubViewMode; role?: ClubRole; isMember: boolean }> {
  if (!viewerId) {
    if (visibility === ClubVisibility.PRIVATE) {
      return { mode: 'hidden', isMember: false };
    }
    return { mode: 'preview', isMember: false };
  }

  const membership = await prisma.clubMember.findFirst({
    where: {
      clubId,
      userId: viewerId,
      status: ClubMemberStatus.ACTIVE,
      leftAt: null,
    },
    select: {
      role: true,
      status: true,
    },
  });

  const isActiveMember = membership?.status === ClubMemberStatus.ACTIVE;

  if (isActiveMember) {
    return { mode: 'member', role: membership.role, isMember: true };
  }

  if (visibility === ClubVisibility.PRIVATE) {
    return { mode: 'hidden', isMember: false };
  }

  return { mode: 'preview', isMember: false };
}
