import { describe, expect, it } from 'vitest';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { generalLimiter } from '../src/middlewares/rateLimit.middleware.js';

describe('Express trust proxy and rate limiter configuration', () => {
  it('configures trust proxy = 1 before registering rate-limit middleware in server.ts', () => {
    const serverSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/server.ts'),
      'utf8'
    );
    const appInitIndex = serverSource.indexOf('const app = express()');
    const trustProxyIndex = serverSource.indexOf("app.set('trust proxy', 1)");
    const limiterIndex = serverSource.indexOf("app.use('/api', generalLimiter)");

    expect(appInitIndex).toBeGreaterThan(-1);
    expect(trustProxyIndex).toBeGreaterThan(appInitIndex);
    expect(limiterIndex).toBeGreaterThan(trustProxyIndex);
  });

  it('does not throw ValidationError when X-Forwarded-For is present with trust proxy = 1', async () => {
    const app = express();
    app.set('trust proxy', 1);
    app.use('/api', generalLimiter);

    let capturedError: unknown = null;
    app.get('/api/health', (_req: Request, res: Response) => {
      res.status(200).json({ ok: true });
    });
    app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      capturedError = err;
      res.status(500).json({ error: 'unexpected' });
    });

    const req = {
      method: 'GET',
      url: '/api/health',
      originalUrl: '/api/health',
      path: '/api/health',
      headers: { 'x-forwarded-for': '203.0.113.10' },
      socket: { remoteAddress: '10.0.0.1' },
      connection: { remoteAddress: '10.0.0.1' },
      ip: '203.0.113.10',
      ips: ['203.0.113.10'],
      app,
      get(name: string) {
        return this.headers[name.toLowerCase() as keyof typeof this.headers];
      },
      header(name: string) {
        return this.get(name);
      },
    } as unknown as Request;

    const statusCalls: number[] = [];
    const res = {
      statusCode: 200,
      headers: {} as Record<string, unknown>,
      setHeader(name: string, value: unknown) {
        this.headers[name.toLowerCase()] = value;
      },
      getHeader(name: string) {
        return this.headers[name.toLowerCase()];
      },
      status(code: number) {
        statusCalls.push(code);
        this.statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    } as unknown as Response;

    await new Promise<void>((resolve) => {
      generalLimiter(req, res, (err?: unknown) => {
        if (err) capturedError = err;
        resolve();
      });
    });

    expect(capturedError).toBeNull();
  });
});
