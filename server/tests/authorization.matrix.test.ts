import { describe, expect, it, vi, beforeEach } from 'vitest';
import { UserRole, UserStatus } from '@prisma/client';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  userFindUnique: vi.fn(),
}));

vi.mock('../src/lib/tokens.js', () => ({
  verifyAccessToken: mocks.verifyAccessToken,
}));

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    user: {
      findUnique: mocks.userFindUnique,
    },
  },
}));

import { requireAuth, requireAdmin, optionalAuth } from '../src/middlewares/auth.middleware.js';

function makeRes() {
  return {} as never;
}

describe('T-130 API authorization matrix (middleware & role gates)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects anonymous requests to requireAuth with 401 UNAUTHENTICATED', async () => {
    const next = vi.fn();
    await requireAuth({ headers: {} } as never, makeRes(), next);
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401, code: 'UNAUTHENTICATED' })
    );
  });

  it('rejects invalid or expired tokens with 401 UNAUTHENTICATED', async () => {
    mocks.verifyAccessToken.mockReturnValue(null);
    const next = vi.fn();
    await requireAuth({ headers: { authorization: 'Bearer bad-token' } } as never, makeRes(), next);
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401, code: 'UNAUTHENTICATED' })
    );
  });

  it('rejects deleted accounts with 401 UNAUTHENTICATED', async () => {
    mocks.verifyAccessToken.mockReturnValue({ sub: 'deleted-user' });
    mocks.userFindUnique.mockResolvedValue({
      id: 'deleted-user',
      role: UserRole.USER,
      status: UserStatus.DELETED,
      username: 'deleted',
      displayName: 'Deleted user',
      email: 'deleted@example.invalid',
    });
    const next = vi.fn();
    await requireAuth({ headers: { authorization: 'Bearer valid' } } as never, makeRes(), next);
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401, code: 'UNAUTHENTICATED' })
    );
  });

  it('rejects suspended accounts with 403 ACCOUNT_SUSPENDED', async () => {
    mocks.verifyAccessToken.mockReturnValue({ sub: 'suspended-user' });
    mocks.userFindUnique.mockResolvedValue({
      id: 'suspended-user',
      role: UserRole.USER,
      status: UserStatus.SUSPENDED,
      username: 'suspended',
      displayName: 'Suspended',
      email: 's@example.test',
    });
    const next = vi.fn();
    await requireAuth({ headers: { authorization: 'Bearer valid' } } as never, makeRes(), next);
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 403, code: 'ACCOUNT_SUSPENDED' })
    );
  });

  it('attaches active user on valid token', async () => {
    const activeUser = {
      id: 'user-1',
      role: UserRole.USER,
      status: UserStatus.ACTIVE,
      username: 'reader1',
      displayName: 'Reader One',
      email: 'reader1@example.test',
    };
    mocks.verifyAccessToken.mockReturnValue({ sub: 'user-1' });
    mocks.userFindUnique.mockResolvedValue(activeUser);
    const req = { headers: { authorization: 'Bearer valid' } } as Record<string, unknown>;
    const next = vi.fn();
    await requireAuth(req as never, makeRes(), next);
    expect(req.user).toEqual(activeUser);
    expect(next).toHaveBeenCalledWith();
  });

  it('denies non-admin users on requireAdmin with 404 NOT_FOUND to prevent route discovery', async () => {
    const regularUser = {
      id: 'user-1',
      role: UserRole.USER,
      status: UserStatus.ACTIVE,
      username: 'reader1',
      displayName: 'Reader One',
      email: 'reader1@example.test',
    };
    mocks.verifyAccessToken.mockReturnValue({ sub: 'user-1' });
    mocks.userFindUnique.mockResolvedValue(regularUser);
    const req = { headers: { authorization: 'Bearer valid' }, user: regularUser } as Record<
      string,
      unknown
    >;
    const next = vi.fn();

    requireAdmin(req as never, makeRes(), next);
    await vi.waitFor(() =>
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 404, code: 'NOT_FOUND' })
      )
    );
  });

  it('allows ADMIN users through requireAdmin', async () => {
    const adminUser = {
      id: 'admin-1',
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      username: 'admin',
      displayName: 'Admin',
      email: 'admin@example.test',
    };
    mocks.verifyAccessToken.mockReturnValue({ sub: 'admin-1' });
    mocks.userFindUnique.mockResolvedValue(adminUser);
    const req = { headers: { authorization: 'Bearer valid' } } as Record<string, unknown>;
    const next = vi.fn();

    requireAdmin(req as never, makeRes(), next);
    await vi.waitFor(() => expect(next).toHaveBeenCalledWith());
    expect(req.user).toEqual(adminUser);
  });

  it('treats suspended or invalid optionalAuth callers as anonymous guests', async () => {
    mocks.verifyAccessToken.mockReturnValue({ sub: 'suspended-user' });
    mocks.userFindUnique.mockResolvedValue({
      id: 'suspended-user',
      role: UserRole.USER,
      status: UserStatus.SUSPENDED,
      username: 'suspended',
      displayName: 'Suspended',
      email: 's@example.test',
    });
    const req = { headers: { authorization: 'Bearer valid' } } as Record<string, unknown>;
    const next = vi.fn();

    await optionalAuth(req as never, makeRes(), next);
    expect(req.user).toBeNull();
    expect(next).toHaveBeenCalledWith();
  });
});
