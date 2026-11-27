import { Request, Response, NextFunction } from 'express';
import * as authService from '../services/auth.service.js';
import { env } from '../config/env.js';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/api/v1/auth',
  domain: env.COOKIE_DOMAIN === 'localhost' ? undefined : env.COOKIE_DOMAIN,
  maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
};

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await authService.registerUser(req.body);

    res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);

    res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'Account created successfully.',
      data: {
        user: result.user,
        accessToken: result.accessToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { identifier, password } = req.body;
    const result = await authService.loginUser(identifier, password);

    res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Logged in successfully.',
      data: {
        user: result.user,
        accessToken: result.accessToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const rawToken = req.cookies?.refreshToken;
    const result = await authService.refreshSession(rawToken);

    res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Session refreshed successfully.',
      data: {
        user: result.user,
        accessToken: result.accessToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const rawToken = req.cookies?.refreshToken;
    await authService.logoutUser(rawToken);

    res.clearCookie('refreshToken', {
      path: '/api/v1/auth',
      domain: env.COOKIE_DOMAIN === 'localhost' ? undefined : env.COOKIE_DOMAIN,
    });

    res.json({
      statusCode: 200,
      success: true,
      message: 'Logged out successfully.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = req.body;
    await authService.requestPasswordReset(email);

    res.json({
      statusCode: 200,
      success: true,
      message: 'If that email address exists in our system, a password reset link has been dispatched.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { token, password } = req.body;
    await authService.resetPassword(token, password);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Password reset successfully. You may now log in with your new password.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}
