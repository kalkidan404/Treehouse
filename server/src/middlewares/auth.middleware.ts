import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../lib/tokens.js';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../lib/errors.js';
import { User, UserRole, UserStatus } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  status: UserStatus;
  username: string;
  displayName: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser | null;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new ApiError(401, 'UNAUTHENTICATED', 'Authentication required.'));
  }

  const token = authHeader.substring(7).trim();
  const payload = verifyAccessToken(token);

  if (!payload) {
    return next(new ApiError(401, 'UNAUTHENTICATED', 'Invalid or expired access token.'));
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        role: true,
        status: true,
        username: true,
        displayName: true,
        email: true,
      },
    });

    if (!user || user.status === UserStatus.DELETED) {
      return next(new ApiError(401, 'UNAUTHENTICATED', 'Account not found.'));
    }

    if (user.status === UserStatus.SUSPENDED) {
      return next(new ApiError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended.'));
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }

  const token = authHeader.substring(7).trim();
  const payload = verifyAccessToken(token);

  if (!payload) {
    req.user = null;
    return next();
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        role: true,
        status: true,
        username: true,
        displayName: true,
        email: true,
      },
    });

    if (user && user.status === UserStatus.ACTIVE) {
      req.user = user;
    } else {
      req.user = null;
    }

    next();
  } catch {
    req.user = null;
    next();
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (!req.user || req.user.role !== UserRole.ADMIN) {
      // Per spec: return 404 for non-admins to prevent route discovery
      return next(new ApiError(404, 'NOT_FOUND', 'Route not found.'));
    }
    next();
  });
}
