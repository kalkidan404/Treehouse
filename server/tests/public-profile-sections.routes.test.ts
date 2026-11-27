import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    collectionItem: { findMany: vi.fn() },
    friendship: { findMany: vi.fn() },
  },
}));
vi.mock('../src/config/env.js', () => ({
  env: {
    SUPABASE_PUBLIC_BUCKET: 'test-bucket',
    JWT_ACCESS_SECRET: 'test-secret-with-at-least-16-chars',
  },
}));
vi.mock('../src/lib/storage.js', () => ({
  storage: {
    getPublicUrl: (_bucket: string, path: string) => `https://cdn.example/${path}`,
  },
}));

import { prisma } from '../src/lib/prisma.js';
import { ApiError } from '../src/lib/errors.js';
import userRoutes from '../src/routes/user.routes.js';

const app = express();
app.use('/users', userRoutes);
app.use((error: ApiError, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(error.statusCode || 500).json({
    statusCode: error.statusCode || 500,
    code: error.code || 'INTERNAL_SERVER_ERROR',
  });
});

const readerId = '00000000-0000-4000-8000-000000000001';
const friendId = '00000000-0000-4000-8000-000000000002';

describe('public profile section routes', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: readerId,
      status: 'ACTIVE',
    } as never);
  });

  it('lets guests view the public collection without exposing account fields', async () => {
    vi.mocked(prisma.collectionItem.findMany).mockResolvedValue([
      {
        id: 'item-id',
        userId: readerId,
        title: 'The Open Book',
        author: 'A. Reader',
        createdAt: new Date('2025-01-02T00:00:00.000Z'),
        privateNote: 'must not be returned',
      },
    ] as never);

    const response = await request(app).get('/users/booklover/collection').expect(200);

    expect(response.body.data).toEqual([
      {
        id: 'item-id',
        title: 'The Open Book',
        author: 'A. Reader',
        createdAt: '2025-01-02T00:00:00.000Z',
      },
    ]);
    expect(response.text).not.toContain('privateNote');
    expect(response.text).not.toContain('userId');
  });

  it('lets guests view public friends using only public friend profile fields', async () => {
    vi.mocked(prisma.friendship.findMany).mockResolvedValue([
      {
        id: 'friendship-id',
        userLowId: readerId,
        userHighId: friendId,
        createdAt: new Date('2025-01-03T00:00:00.000Z'),
        userLow: {
          id: readerId,
          username: 'booklover',
          displayName: 'Book Lover',
          avatarPath: null,
        },
        userHigh: {
          id: friendId,
          username: 'anotherreader',
          displayName: 'Another Reader',
          avatarPath: 'avatars/friend.webp',
          email: 'private@example.test',
          passwordHash: 'secret-hash',
          role: 'ADMIN',
        },
      },
    ] as never);

    const response = await request(app).get('/users/booklover/friends').expect(200);

    expect(response.body.data).toEqual([
      {
        id: 'friendship-id',
        friend: {
          id: friendId,
          username: 'anotherreader',
          displayName: 'Another Reader',
          avatarUrl: 'https://cdn.example/avatars/friend.webp',
        },
        createdAt: '2025-01-03T00:00:00.000Z',
      },
    ]);
    expect(response.text).not.toContain('private@example.test');
    expect(response.text).not.toContain('passwordHash');
    expect(response.text).not.toContain('secret-hash');

    const query = vi.mocked(prisma.friendship.findMany).mock.calls[0]?.[0];
    expect(query?.where?.OR).toEqual([
      { userLowId: readerId, userHigh: { is: { status: 'ACTIVE' } } },
      { userHighId: readerId, userLow: { is: { status: 'ACTIVE' } } },
    ]);
  });
});
