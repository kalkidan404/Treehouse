import { prisma } from '../lib/prisma.js';
import { Prisma, RequestStatus } from '@prisma/client';
import { isBlockedBetween } from './block.policy.js';

type EligibilityClient = Pick<Prisma.TransactionClient, 'friendship' | 'bookRequest' | 'block'>;

export async function isEligibleForPrivateConversation(
  userAId: string,
  userBId: string,
  client: EligibilityClient = prisma
): Promise<boolean> {
  if (userAId === userBId) return false;

  // Block check
  if (await isBlockedBetween(userAId, userBId, client)) {
    return false;
  }

  // 1. Check for active friendship
  const lowId = userAId < userBId ? userAId : userBId;
  const highId = userAId < userBId ? userBId : userAId;

  const friendship = await client.friendship.findUnique({
    where: {
      userLowId_userHighId: {
        userLowId: lowId,
        userHighId: highId,
      },
    },
  });

  if (friendship) {
    return true;
  }

  // 2. Check for an accepted BookRequest in either direction
  const acceptedRequest = await client.bookRequest.findFirst({
    where: {
      status: RequestStatus.ACCEPTED,
      OR: [
        { requesterId: userAId, ownerId: userBId },
        { requesterId: userBId, ownerId: userAId },
      ],
    },
    select: { id: true },
  });

  return acceptedRequest !== null;
}
