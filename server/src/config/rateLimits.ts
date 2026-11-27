export interface RateLimitConfig {
  windowMs: number;
  max: number;
  message: string;
}

export const RATE_LIMITS = {
  general: {
    windowMs: 60 * 1000, // 1 min
    max: 300,
    message: 'Too many requests, please slow down.',
  },
  login: {
    windowMs: 15 * 60 * 1000, // 15 min
    max: 10,
    message: 'Too many failed login attempts. Please try again later.',
  },
  register: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 5,
    message: 'Too many accounts created from this IP. Please wait an hour.',
  },
  forgotPassword: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 3,
    message: 'Too many password reset requests. Please wait an hour.',
  },
  messageSend: {
    windowMs: 60 * 1000, // 1 min
    max: 60,
    message: 'You are sending messages too quickly.',
  },
  listingCreate: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 20,
    message: 'Listing creation limit reached for this hour.',
  },
  imageUpload: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 30,
    message: 'Upload limit reached for this hour.',
  },
  bookRequest: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 20,
    message: 'Request limit reached for this hour.',
  },
  clubInvite: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 30,
    message: 'Club invitation limit reached for this hour.',
  },
  report: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 10,
    message: 'Report submission limit reached for this hour.',
  },
} as const;
