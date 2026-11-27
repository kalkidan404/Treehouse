import { prisma } from '../lib/prisma.js';

export interface GenreDTO {
  id: number;
  slug: string;
  name: string;
  sortOrder: number;
}

export async function getAllGenres(): Promise<GenreDTO[]> {
  const genres = await prisma.genre.findMany({
    orderBy: { sortOrder: 'asc' },
  });

  return genres.map((g) => ({
    id: g.id,
    slug: g.slug,
    name: g.name,
    sortOrder: g.sortOrder,
  }));
}
