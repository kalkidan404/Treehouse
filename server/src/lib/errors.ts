export interface ValidationErrorItem {
  path: string;
  message: string;
}

export class ApiError extends Error {
  public statusCode: number;
  public code: string;
  public errors?: ValidationErrorItem[];

  constructor(statusCode: number, code: string, message?: string, errors?: ValidationErrorItem[]) {
    super(message || code);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  static badRequest(code: string, message?: string, errors?: ValidationErrorItem[]) {
    return new ApiError(400, code, message, errors);
  }

  static unauthorized(code = 'UNAUTHENTICATED', message = 'Authentication required') {
    return new ApiError(401, code, message);
  }

  static forbidden(code = 'FORBIDDEN', message = 'Permission denied') {
    return new ApiError(403, code, message);
  }

  static notFound(code = 'NOT_FOUND', message = 'Resource not found') {
    return new ApiError(404, code, message);
  }

  static conflict(code = 'CONFLICT', message = 'Resource conflict') {
    return new ApiError(409, code, message);
  }

  static tooManyRequests(code = 'RATE_LIMITED', message = 'Too many requests') {
    return new ApiError(429, code, message);
  }

  static internal(message = 'Internal server error') {
    return new ApiError(500, 'INTERNAL_SERVER_ERROR', message);
  }
}
