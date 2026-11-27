import { prisma } from '../lib/prisma.js';
import { InvitationStatus } from '@prisma/client';
import { logger } from '../lib/logger.js';

export async function expireOldInvitations(): Promise<number> {
  try {
    const result = await prisma.clubInvitation.updateMany({
      where: {
        status: InvitationStatus.PENDING,
        expiresAt: { lt: new Date() },
      },
      data: {
        status: InvitationStatus.EXPIRED,
      },
    });

    if (result.count > 0) {
      logger.info(`[jobs:expireInvitations] Expired ${result.count} past-due invitations.`);
    }

    return result.count;
  } catch (err) {
    logger.error({ err }, '[jobs:expireInvitations] Failed to expire invitations');
    return 0;
  }
}

export function startInvitationExpiryJob(intervalMs = 24 * 60 * 60 * 1000): NodeJS.Timeout {
  // Run on startup
  expireOldInvitations().catch(() => {});
  // Schedule periodic run
  return setInterval(() => {
    expireOldInvitations().catch(() => {});
  }, intervalMs);
}
