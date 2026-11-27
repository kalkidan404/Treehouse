import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/prisma.js', () => ({ prisma: {} }));
vi.mock('../src/config/env.js', () => ({
  env: { JWT_ACCESS_SECRET: 'test-secret-with-at-least-16-chars' },
}));

import friendsRoutes from '../src/routes/friendship.routes.js';

const app = express();
app.use(express.json());
app.use('/friends', friendsRoutes);
app.use(
  (error: { statusCode?: number; code?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(error.statusCode || 500).json({
      statusCode: error.statusCode || 500,
      code: error.code || 'INTERNAL_SERVER_ERROR',
    });
  }
);

describe('friendship action authentication', () => {
  it.each([
    ['POST', '/friends'],
    ['GET', '/friends?direction=incoming'],
    ['POST', '/friends/request-id/accept'],
    ['POST', '/friends/request-id/reject'],
    ['POST', '/friends/request-id/cancel'],
  ] as const)('requires authentication for %s %s', async (method, path) => {
    const response =
      method === 'GET'
        ? await request(app).get(path)
        : await request(app).post(path).send({ recipientId: '00000000-0000-4000-8000-000000000001' });

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
  });
});
