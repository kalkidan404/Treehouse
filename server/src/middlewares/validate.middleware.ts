import { Request, Response, NextFunction } from 'express';
import { ZodTypeAny, ZodError } from 'zod';
import { ApiError, ValidationErrorItem } from '../lib/errors.js';

// ZodTypeAny (instead of AnyZodObject) allows schemas wrapped in .refine() / .superRefine()
// (which produce ZodEffects) to be passed directly without casting.
export interface ValidationSchema {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export function validate(schema: ValidationSchema) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const errorItems: ValidationErrorItem[] = [];

    if (schema.params) {
      const result = await schema.params.safeParseAsync(req.params);
      if (!result.success) {
        errorItems.push(...formatZodIssues(result.error, 'params'));
      } else {
        req.params = result.data;
      }
    }

    if (schema.query) {
      const result = await schema.query.safeParseAsync(req.query);
      if (!result.success) {
        errorItems.push(...formatZodIssues(result.error, 'query'));
      } else {
        req.query = result.data;
      }
    }

    if (schema.body) {
      const result = await schema.body.safeParseAsync(req.body);
      if (!result.success) {
        errorItems.push(...formatZodIssues(result.error, 'body'));
      } else {
        req.body = result.data;
      }
    }

    if (errorItems.length > 0) {
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Input validation failed', errorItems));
    }

    next();
  };
}

function formatZodIssues(error: ZodError, prefix: string): ValidationErrorItem[] {
  return error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : prefix;
    return {
      path,
      message: issue.message,
    };
  });
}
