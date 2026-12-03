import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import type { Logger } from 'pino';
import { ZodError } from 'zod';

import { AppError, type ErrorDetail } from './AppError';

function formatZodIssues(err: ZodError): readonly ErrorDetail[] {
  return err.issues.map((issue) => ({
    field: issue.path.join('.') || undefined,
    message: issue.message,
  }));
}

function mapPrismaError(err: Prisma.PrismaClientKnownRequestError): AppError | null {
  if (err.code === 'P2002') {
    return new AppError(409, 'CONFLICT', 'A record with the provided unique value already exists');
  }
  if (err.code === 'P2025') {
    return new AppError(404, 'NOT_FOUND', 'Requested record was not found');
  }
  if (err.code === 'P2003') {
    return new AppError(400, 'VALIDATION_ERROR', 'Referenced record does not exist');
  }
  return null;
}

/** 404 catch-all middleware for unmatched API routes. */
export function notFoundMiddleware(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, 'NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`));
}

/** Centralized Express error middleware returning uniform structured JSON errors. */
export function createErrorHandler(logger: Logger) {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const requestId = req.requestId ?? 'unknown';

    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          requestId,
          ...(err.details ? { details: err.details } : {}),
        },
      });
      return;
    }

    if (err instanceof ZodError) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          requestId,
          details: formatZodIssues(err),
        },
      });
      return;
    }

    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      const mapped = mapPrismaError(err);
      if (mapped) {
        res.status(mapped.statusCode).json({
          error: { code: mapped.code, message: mapped.message, requestId },
        });
        return;
      }
    }

    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Malformed JSON request body', requestId },
      });
      return;
    }

    logger.error({ err, requestId, path: req.originalUrl }, 'Unhandled server error');
    res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error', requestId },
    });
  };
}
