import rateLimit from 'express-rate-limit';
import { RATE_LIMITS, RateLimitConfig } from '../config/rateLimits.js';
import { ApiError } from '../lib/errors.js';

export function createRateLimiter(config: RateLimitConfig) {
  return rateLimit({
    windowMs: config.windowMs,
    max: config.max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new ApiError(429, 'RATE_LIMITED', config.message));
    },
  });
}

export const generalLimiter = createRateLimiter(RATE_LIMITS.general);
export const loginLimiter = createRateLimiter(RATE_LIMITS.login);
export const registerLimiter = createRateLimiter(RATE_LIMITS.register);
export const forgotPasswordLimiter = createRateLimiter(RATE_LIMITS.forgotPassword);
export const messageLimiter = createRateLimiter(RATE_LIMITS.messageSend);
export const listingLimiter = createRateLimiter(RATE_LIMITS.listingCreate);
export const uploadLimiter = createRateLimiter(RATE_LIMITS.imageUpload);
export const bookRequestLimiter = createRateLimiter(RATE_LIMITS.bookRequest);
export const clubInviteLimiter = createRateLimiter(RATE_LIMITS.clubInvite);
export const reportLimiter = createRateLimiter(RATE_LIMITS.report);
