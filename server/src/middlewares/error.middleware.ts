import { Request, Response, NextFunction } from 'express';
import { ApiError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { env } from '../config/env.js';

export function errorMiddleware(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      statusCode: err.statusCode,
      success: false,
      message: err.message,
      data: {
        code: err.code,
        ...(err.errors && { errors: err.errors }),
      },
    });
  }

  // Handle Multer upload errors
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        statusCode: 413,
        success: false,
        message: 'File exceeds maximum upload size of 5 MB.',
        data: { code: 'FILE_TOO_LARGE' },
      });
    }
    return res.status(400).json({
      statusCode: 400,
      success: false,
      message: err.message,
      data: { code: 'UPLOAD_ERROR' },
    });
  }

  // Unexpected unhandled error
  logger.error({ err }, '[errorMiddleware] Unhandled server error');

  return res.status(500).json({
    statusCode: 500,
    success: false,
    message: 'An unexpected internal error occurred.',
    data: {
      code: 'INTERNAL_SERVER_ERROR',
      ...(env.NODE_ENV !== 'production' && { details: err.message }),
    },
  });
}
