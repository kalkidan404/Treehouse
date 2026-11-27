import { prisma } from '../lib/prisma.js';
import { withTransaction } from '../lib/tx.js';
import { ApiError } from '../lib/errors.js';
import { ReportResolution, ReportStatus, UserStatus, Prisma } from '@prisma/client';
import { decodeCursor, encodeCursor } from '../lib/cursor.js';
import { serializeAvatarUrl } from '../serializers/user.serializer.js';

export interface AdminReportDTO {
  id: string;
  targetType: string;
  target: {
    id: string;
    label: string;
  };
  reporter: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  reason: string;
  details: string | null;
  status: ReportStatus;
  resolution: ReportResolution;
  resolvedAt: string | null;
  createdAt: string;
}

export async function listReports(
  status?: ReportStatus,
  cursor?: string,
  limit = 24
): Promise<{ items: AdminReportDTO[]; nextCursor: string | null }> {
  const decoded = decodeCursor(cursor);

  const where: Prisma.ReportWhereInput = {
    ...(status && { status }),
    ...(decoded && {
      OR: [
        { createdAt: { lt: decoded.createdAt } },
        { createdAt: decoded.createdAt, id: { lt: decoded.id } },
      ],
    }),
  };

  const reports = await prisma.report.findMany({
    where,
    take: limit + 1,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: {
      reporter: { select: { id: true, username: true, displayName: true, avatarPath: true } },
      listing: { select: { id: true, title: true } },
      reportedUser: { select: { id: true, username: true, displayName: true } },
      club: { select: { id: true, name: true } },
    },
  });

  const hasMore = reports.length > limit;
  const items = hasMore ? reports.slice(0, limit) : reports;
  const lastItem = items[items.length - 1];
  const nextCursor = hasMore && lastItem ? encodeCursor(lastItem.createdAt, lastItem.id) : null;

  return {
    items: items.map((r) => {
      let targetLabel = '';
      let targetId = '';
      if (r.listing) {
        targetLabel = `Listing: "${r.listing.title}"`;
        targetId = r.listing.id;
      } else if (r.reportedUser) {
        targetLabel = `User: @${r.reportedUser.username} (${r.reportedUser.displayName})`;
        targetId = r.reportedUser.id;
      } else if (r.club) {
        targetLabel = `Club: "${r.club.name}"`;
        targetId = r.club.id;
      }

      return {
        id: r.id,
        targetType: r.targetType,
        target: { id: targetId, label: targetLabel },
        reporter: {
          id: r.reporter.id,
          username: r.reporter.username,
          displayName: r.reporter.displayName,
          avatarUrl: serializeAvatarUrl(r.reporter.avatarPath),
        },
        reason: r.reason,
        details: r.details,
        status: r.status,
        resolution: r.resolution,
        resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      };
    }),
    nextCursor,
  };
}

export async function resolveReport(
  reportId: string,
  adminId: string,
  action: 'DISMISS' | 'HIDE_LISTING' | 'SUSPEND_USER' | 'NONE',
  note?: string
): Promise<void> {
  const report = await prisma.report.findUnique({
    where: { id: reportId },
  });

  if (!report) {
    throw new ApiError(404, 'NOT_FOUND', 'Report not found.');
  }

  await withTransaction(async (tx) => {
    let resolution: ReportResolution = ReportResolution.NONE;
    let status: ReportStatus = ReportStatus.RESOLVED;

    if (action === 'DISMISS') {
      status = ReportStatus.DISMISSED;
    } else if (action === 'HIDE_LISTING' && report.listingId) {
      resolution = ReportResolution.LISTING_HIDDEN;
      await tx.listing.update({
        where: { id: report.listingId },
        data: { hiddenAt: new Date() },
      });
    } else if (action === 'SUSPEND_USER' && report.targetUserId) {
      resolution = ReportResolution.USER_SUSPENDED;
      await tx.user.update({
        where: { id: report.targetUserId },
        data: { status: UserStatus.SUSPENDED },
      });
      // Revoke all refresh tokens immediately
      await tx.refreshToken.updateMany({
        where: { userId: report.targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await tx.report.update({
      where: { id: reportId },
      data: {
        status,
        resolution,
        resolvedById: adminId,
        resolvedAt: new Date(),
        details: note ? `${report.details || ''}\n[Admin note: ${note}]` : report.details,
      },
    });
  });
}

export async function hideListing(listingId: string): Promise<void> {
  await prisma.listing.update({
    where: { id: listingId },
    data: { hiddenAt: new Date() },
  });
}

export async function unhideListing(listingId: string): Promise<void> {
  await prisma.listing.update({
    where: { id: listingId },
    data: { hiddenAt: null },
  });
}

export async function suspendUser(userId: string): Promise<void> {
  await withTransaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { status: UserStatus.SUSPENDED },
    });
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}

export async function unsuspendUser(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { status: UserStatus.ACTIVE },
  });
}
