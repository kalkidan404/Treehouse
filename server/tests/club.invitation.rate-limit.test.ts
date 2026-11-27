import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole, UserStatus } from '@prisma/client';

const mocks = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  inviteUserToClub: vi.fn(),
}));

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    user: { findUnique: mocks.userFindUnique },
    bookClub: { findMany: vi.fn() },
  },
}));
vi.mock('../src/config/env.js', () => ({
  env: { JWT_ACCESS_SECRET: 'test-secret-with-at-least-16-chars', SUPABASE_PUBLIC_BUCKET: 'public' },
}));
vi.mock('../src/services/clubInvitation.service.js', () => ({
  inviteUserToClub: mocks.inviteUserToClub,
  listClubPendingInvitations: vi.fn(),
  listMyInvitations: vi.fn(),
  getClubInvitationPreview: vi.fn(),
  acceptClubInvitation: vi.fn(),
  declineClubInvitation: vi.fn(),
  cancelClubInvitation: vi.fn(),
}));

import clubRoutes from '../src/routes/club.routes.js';
import { signAccessToken } from '../src/lib/tokens.js';

const app = express();
app.use(express.json());
app.use('/clubs', clubRoutes);
app.use(
  (
    error: { statusCode?: number; code?: string },
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    res.status(error.statusCode || 500).json({
      statusCode: error.statusCode || 500,
      code: error.code || 'INTERNAL_SERVER_ERROR',
    });
  }
);

const ownerId = '00000000-0000-4000-8000-000000000001';
const clubId = '00000000-0000-4000-8000-000000000002';
const inviteeId = '00000000-0000-4000-8000-000000000003';

describe('club invitation rate limit', () => {
  beforeEach(() => {
    mocks.userFindUnique.mockResolvedValue({
      id: ownerId,
      role: UserRole.USER,
      status: UserStatus.ACTIVE,
      username: 'owner',
      displayName: 'Owner',
      email: 'owner@example.test',
    });
    mocks.inviteUserToClub.mockResolvedValue({
      id: '00000000-0000-4000-8000-000000000004',
      status: 'PENDING',
    });
  });

  it('limits club invitation creation to the configured per-hour maximum', async () => {
    const token = signAccessToken({ userId: ownerId, role: UserRole.USER });
    const outcomes: number[] = [];

    for (let index = 0; index < 31; index += 1) {
      const response = await request(app)
        .post(`/clubs/${clubId}/invitations`)
        .set('Authorization', `Bearer ${token}`)
        .send({ userId: inviteeId });
      outcomes.push(response.status);
    }

    expect(outcomes.slice(0, 30)).toEqual(Array(30).fill(201));
    expect(outcomes[30]).toBe(429);
    expect(mocks.inviteUserToClub).toHaveBeenCalledTimes(30);
  }, 15_000);
});
