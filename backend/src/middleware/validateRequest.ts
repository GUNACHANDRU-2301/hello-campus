import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';

export interface RequestValidationSchemas {
  readonly body?: ZodType<unknown>;
  readonly query?: ZodType<unknown>;
  readonly params?: ZodType<unknown>;
}

/** Validates request body, query, and params against Zod schemas, updating parsed values cleanly. */
export function validateRequest(schemas: RequestValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params) as Request['params'];
      }
      if (schemas.query) {
        const parsedQuery = schemas.query.parse(req.query) as Record<string, unknown>;
        Object.assign(req.query, parsedQuery);
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
