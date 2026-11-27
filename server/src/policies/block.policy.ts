import { prisma } from '../lib/prisma.js';
import { Prisma } from '@prisma/client';

type BlockClient = Pick<Prisma.TransactionClient, 'block'>;

export async function isBlockedBetween(
  userAId: string,
  userBId: string,
  client: BlockClient = prisma
): Promise<boolean> {
  if (!userAId || !userBId || userAId === userBId) {
    return false;
  }

  const block = await client.block.findFirst({
    where: {
      OR: [
        { blockerId: userAId, blockedId: userBId },
        { blockerId: userBId, blockedId: userAId },
      ],
    },
    select: { blockerId: true },
  });

  return block !== null;
}

export async function getBlockedUserIds(userId: string): Promise<string[]> {
  if (!userId) return [];

  const blocks = await prisma.block.findMany({
    where: {
      OR: [
        { blockerId: userId },
        { blockedId: userId },
      ],
    },
    select: {
      blockerId: true,
      blockedId: true,
    },
  });

  const ids = new Set<string>();
  for (const b of blocks) {
    if (b.blockerId === userId) ids.add(b.blockedId);
    if (b.blockedId === userId) ids.add(b.blockerId);
  }
  return Array.from(ids);
}
