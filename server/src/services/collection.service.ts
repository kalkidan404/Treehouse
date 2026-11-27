import { prisma } from '../lib/prisma.js';
import { ApiError } from '../lib/errors.js';

export interface CollectionItemDTO {
  id: string;
  title: string;
  author: string;
  createdAt: string;
}

export async function getUserCollection(userId: string): Promise<CollectionItemDTO[]> {
  const items = await prisma.collectionItem.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });

  return items.map((i) => ({
    id: i.id,
    title: i.title,
    author: i.author,
    createdAt: i.createdAt.toISOString(),
  }));
}

export async function addCollectionItem(
  userId: string,
  input: { title: string; author: string }
): Promise<CollectionItemDTO> {
  const count = await prisma.collectionItem.count({ where: { userId } });
  if (count >= 200) {
    throw new ApiError(409, 'COLLECTION_LIMIT_REACHED', 'Your collection has reached the maximum of 200 books.');
  }

  const item = await prisma.collectionItem.create({
    data: {
      userId,
      title: input.title.trim(),
      author: input.author.trim(),
    },
  });

  return {
    id: item.id,
    title: item.title,
    author: item.author,
    createdAt: item.createdAt.toISOString(),
  };
}

export async function updateCollectionItem(
  userId: string,
  itemId: string,
  input: { title?: string; author?: string }
): Promise<CollectionItemDTO> {
  const item = await prisma.collectionItem.findUnique({
    where: { id: itemId },
  });

  if (!item || item.userId !== userId) {
    throw new ApiError(404, 'NOT_FOUND', 'Collection item not found.');
  }

  const updated = await prisma.collectionItem.update({
    where: { id: itemId },
    data: {
      ...(input.title && { title: input.title.trim() }),
      ...(input.author && { author: input.author.trim() }),
    },
  });

  return {
    id: updated.id,
    title: updated.title,
    author: updated.author,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function deleteCollectionItem(userId: string, itemId: string): Promise<void> {
  const item = await prisma.collectionItem.findUnique({
    where: { id: itemId },
  });

  if (!item || item.userId !== userId) {
    throw new ApiError(404, 'NOT_FOUND', 'Collection item not found.');
  }

  await prisma.collectionItem.delete({
    where: { id: itemId },
  });
}
