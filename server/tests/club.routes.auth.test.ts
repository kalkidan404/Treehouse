import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ clubFindMany: vi.fn().mockResolvedValue([]) }));
vi.mock('../src/lib/prisma.js', () => ({
  prisma: { bookClub: { findMany: mocks.clubFindMany } },
}));
vi.mock('../src/config/env.js', () => ({
  env: { JWT_ACCESS_SECRET: 'test-secret-with-at-least-16-chars' },
}));

import clubRoutes from '../src/routes/club.routes.js';
import clubInvitationRoutes from '../src/routes/clubInvitation.routes.js';
import clubJoinRequestRoutes from '../src/routes/clubJoinRequest.routes.js';

const app = express();
app.use(express.json());
app.use('/clubs', clubRoutes);
app.use('/club-invitations', clubInvitationRoutes);
app.use('/club-join-requests', clubJoinRequestRoutes);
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

describe('club API authorization', () => {
  it('allows guests to request public discovery', async () => {
    const response = await request(app).get('/clubs/discover');

    expect(response.status).toBe(200);
    expect(mocks.clubFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ visibility: 'PUBLIC' }) })
    );
  });

  it.each([
    ['GET', '/clubs/mine'],
    ['GET', '/clubs/00000000-0000-4000-8000-000000000001/members'],
    ['GET', '/club-invitations/00000000-0000-4000-8000-000000000001/preview'],
    ['POST', '/clubs/00000000-0000-4000-8000-000000000001/join'],
    ['POST', '/clubs/00000000-0000-4000-8000-000000000001/join-requests'],
    ['POST', '/clubs/00000000-0000-4000-8000-000000000001/invitations'],
    ['POST', '/club-join-requests/00000000-0000-4000-8000-000000000001/cancel'],
  ] as const)('requires authentication for %s %s', async (method, path) => {
    const response = method === 'GET' ? await request(app).get(path) : await request(app).post(path);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
  });
});
