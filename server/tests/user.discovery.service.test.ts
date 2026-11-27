import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    user: { findMany: vi.fn(), findUnique: vi.fn() },
    listing: { count: vi.fn() },
    collectionItem: { count: vi.fn() },
    friendship: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    friendshipRequest: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn() },
    conversation: { findUnique: vi.fn() },
    block: { findMany: vi.fn(), findFirst: vi.fn() },
  },
}));
vi.mock('../src/config/env.js', () => ({
  env: { SUPABASE_PUBLIC_BUCKET: 'test-bucket' },
}));
vi.mock('../src/lib/storage.js', () => ({
  storage: {
    getPublicUrl: (_bucket: string, path: string) => `https://cdn.example/${path}`,
  },
}));

import { prisma } from '../src/lib/prisma.js';
import { encodeCursor } from '../src/lib/cursor.js';
import { getPublicProfile, listReaders } from '../src/services/user.service.js';
import { listReadersQuerySchema } from '../src/schemas/user.schema.js';

const USER_A = '00000000-0000-4000-8000-000000000001';
const USER_B = '00000000-0000-4000-8000-000000000002';
const USER_C = '00000000-0000-4000-8000-000000000003';
const USER_D = '00000000-0000-4000-8000-000000000004';

function makeReader(
  id: string,
  locationVisibility: 'PUBLIC' | 'HIDDEN' = 'PUBLIC',
  createdAt = new Date('2025-01-01T00:00:00.000Z')
) {
  return {
    id,
    status: 'ACTIVE',
    username: 'reader',
    displayName: 'Reader',
    bio: 'A reader',
    avatarPath: null,
    city: 'Seattle',
    country: 'US',
    locationVisibility,
    currentReadingTitle: 'A Book',
    currentReadingAuthor: 'An Author',
    createdAt,
    email: 'private@example.test',
    passwordHash: 'never-return-this',
    role: 'ADMIN',
    refreshTokens: [{ tokenHash: 'private-token' }],
    interests: [{ genre: { id: 1, slug: 'fiction', name: 'Fiction' } }],
  };
}

describe('reader discovery service', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma.user.findMany).mockResolvedValue([] as never);
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.block.findMany).mockResolvedValue([] as never);
    vi.mocked(prisma.friendship.findMany).mockResolvedValue([] as never);
    vi.mocked(prisma.friendshipRequest.findMany).mockResolvedValue([] as never);
  });

  it('keeps name search and cursor predicates together', async () => {
    const cursorDate = new Date('2025-01-02T00:00:00.000Z');
    const cursor = encodeCursor(cursorDate, USER_A);

    await listReaders({ q: '  Ada  ', cursor });

    const where = vi.mocked(prisma.user.findMany).mock.calls[0]?.[0].where;
    expect(where?.AND).toEqual([
      {
        OR: [
          { username: { contains: 'ada', mode: 'insensitive' } },
          { displayName: { contains: 'Ada', mode: 'insensitive' } },
        ],
      },
      {
        OR: [
          { createdAt: { lt: cursorDate } },
          { createdAt: cursorDate, id: { lt: USER_A } },
        ],
      },
    ]);
  });

  it('caps page size at 50 and validates pagination inputs', async () => {
    const readers = Array.from({ length: 51 }, (_, index) =>
      makeReader(
        `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
        'PUBLIC',
        new Date(Date.UTC(2025, 0, index + 1))
      )
    );
    vi.mocked(prisma.user.findMany).mockResolvedValue(readers as never);

    const page = await listReaders({ limit: 500 });
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 51 })
    );
    expect(page.items).toHaveLength(50);
    expect(page.nextCursor).toBeTruthy();

    expect(listReadersQuerySchema.safeParse({ limit: '51' }).success).toBe(false);
    expect(listReadersQuerySchema.safeParse({ limit: '1.5' }).success).toBe(false);
    expect(listReadersQuerySchema.safeParse({ limit: '0' }).success).toBe(false);
    expect(listReadersQuerySchema.safeParse({ cursor: '' }).success).toBe(false);
    await expect(listReaders({ limit: 1.5 })).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_PAGINATION',
    });
    await expect(listReaders({ cursor: 'not-a-valid-cursor' })).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_CURSOR',
    });
  });

  it('allows guests to browse only public fields and respects location visibility', async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      makeReader(USER_A, 'HIDDEN'),
      makeReader(USER_B, 'PUBLIC'),
    ] as never);

    const result = await listReaders({}, null);

    expect(result.items[0]).toMatchObject({
      username: 'reader',
      city: null,
      country: null,
      interests: [{ slug: 'fiction', name: 'Fiction' }],
      isMe: false,
    });
    expect(result.items[1]).toMatchObject({ city: 'Seattle', country: 'US' });
    for (const reader of result.items) {
      expect(reader).not.toHaveProperty('email');
      expect(reader).not.toHaveProperty('passwordHash');
      expect(reader).not.toHaveProperty('role');
      expect(reader).not.toHaveProperty('refreshTokens');
      expect(reader).not.toHaveProperty('viewer');
      expect(reader).not.toHaveProperty('counts');
    }

    const query = vi.mocked(prisma.user.findMany).mock.calls[0]?.[0];
    expect(query?.select).not.toHaveProperty('email');
    expect(query?.select).not.toHaveProperty('passwordHash');
    expect(query?.select).not.toHaveProperty('role');
    expect(prisma.block.findMany).not.toHaveBeenCalled();
  });

  it('does not expose member-only profile counts or private fields to guests', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(makeReader(USER_A) as never);

    const profile = await getPublicProfile('reader');

    expect(profile).not.toHaveProperty('counts');
    expect(profile).not.toHaveProperty('viewer');
    expect(profile).not.toHaveProperty('email');
    expect(profile).not.toHaveProperty('passwordHash');
    expect(profile).not.toHaveProperty('role');
    expect(profile).not.toHaveProperty('refreshTokens');
    expect(prisma.collectionItem.count).not.toHaveBeenCalled();
    expect(prisma.friendship.count).not.toHaveBeenCalled();

    const query = vi.mocked(prisma.user.findUnique).mock.calls[0]?.[0];
    expect(query?.select).not.toHaveProperty('email');
    expect(query?.select).not.toHaveProperty('passwordHash');
    expect(query?.select).not.toHaveProperty('role');
  });

  it('limits country browsing to readers who made their location public', async () => {
    await listReaders({ country: 'us' });

    const where = vi.mocked(prisma.user.findMany).mock.calls[0]?.[0].where;
    expect(where).toMatchObject({
      country: 'US',
      locationVisibility: 'PUBLIC',
    });
    expect(listReadersQuerySchema.safeParse({ country: 'XX' }).success).toBe(false);
  });

  it('includes batched friendship states for authenticated reader cards', async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { ...makeReader(USER_B), username: 'friend' },
      { ...makeReader(USER_C), username: 'outgoing' },
      { ...makeReader(USER_D), username: 'incoming' },
    ] as never);
    vi.mocked(prisma.friendship.findMany).mockResolvedValue([
      { userLowId: USER_A, userHighId: USER_B },
    ] as never);
    vi.mocked(prisma.friendshipRequest.findMany).mockResolvedValue([
      { id: 'outgoing-request', senderId: USER_A, recipientId: USER_C },
      { id: 'incoming-request', senderId: USER_D, recipientId: USER_A },
    ] as never);

    const result = await listReaders({}, USER_A);

    expect(result.items.map((item) => item.viewer)).toEqual([
      expect.objectContaining({ relationshipState: 'FRIENDS' }),
      expect.objectContaining({
        relationshipState: 'OUTGOING_PENDING',
        friendRequestId: 'outgoing-request',
      }),
      expect.objectContaining({
        relationshipState: 'INCOMING_PENDING',
        friendRequestId: 'incoming-request',
      }),
    ]);
    expect(prisma.friendship.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { userLowId: USER_A, userHighId: { in: [USER_B, USER_C, USER_D] } },
            { userHighId: USER_A, userLowId: { in: [USER_B, USER_C, USER_D] } },
          ],
        },
      })
    );
    expect(prisma.friendshipRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'PENDING',
          OR: [
            { senderId: USER_A, recipientId: { in: [USER_B, USER_C, USER_D] } },
            { recipientId: USER_A, senderId: { in: [USER_B, USER_C, USER_D] } },
          ],
        },
      })
    );
  });
});
