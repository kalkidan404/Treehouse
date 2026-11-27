import { prisma } from '../lib/prisma.js';
import { ApiError } from '../lib/errors.js';
import { ReportReason, ReportStatus, ReportTargetType } from '@prisma/client';

export async function createReport(
  reporterId: string,
  input: {
    targetType: ReportTargetType;
    targetId: string;
    reason: ReportReason;
    details?: string | null;
  }
): Promise<{ id: string }> {
  let listingId: string | null = null;
  let targetUserId: string | null = null;
  let clubId: string | null = null;

  if (input.targetType === ReportTargetType.LISTING) {
    const listing = await prisma.listing.findUnique({
      where: { id: input.targetId },
      select: { id: true, ownerId: true },
    });
    if (!listing) {
      throw new ApiError(404, 'NOT_FOUND', 'Listing not found.');
    }
    listingId = listing.id;
  } else if (input.targetType === ReportTargetType.USER) {
    if (input.targetId === reporterId) {
      throw new ApiError(400, 'SELF_REPORT', 'You cannot report yourself.');
    }
    const user = await prisma.user.findUnique({
      where: { id: input.targetId },
      select: { id: true },
    });
    if (!user) {
      throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    }
    targetUserId = user.id;
  } else if (input.targetType === ReportTargetType.CLUB) {
    const club = await prisma.bookClub.findUnique({
      where: { id: input.targetId },
      select: { id: true },
    });
    if (!club) {
      throw new ApiError(404, 'NOT_FOUND', 'Club not found.');
    }
    clubId = club.id;
  }

  // Check for open report
  const existingOpen = await prisma.report.findFirst({
    where: {
      reporterId,
      status: ReportStatus.OPEN,
      ...(listingId && { listingId }),
      ...(targetUserId && { targetUserId }),
      ...(clubId && { clubId }),
    },
  });

  if (existingOpen) {
    throw new ApiError(409, 'DUPLICATE_REPORT', 'You already have an open report for this item.');
  }

  const report = await prisma.report.create({
    data: {
      reporterId,
      targetType: input.targetType,
      listingId,
      targetUserId,
      clubId,
      reason: input.reason,
      details: input.details ? input.details.trim() : null,
      status: ReportStatus.OPEN,
    },
  });

  return { id: report.id };
}
