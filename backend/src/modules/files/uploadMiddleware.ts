import type { NextFunction, Request, RequestHandler, Response } from 'express';
import multer from 'multer';

import { AppError, ValidationError } from '../../errors/AppError';

/** Builds single-file memory multipart upload middleware with strict byte-size caps. */
export function createSingleFileUploadMiddleware(
  fieldName: string,
  maxUploadBytes: number,
  required = true
): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxUploadBytes,
      files: 1,
    },
  }).single(fieldName);

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.is('multipart/form-data')) {
      if (required) {
        next(new ValidationError(`Missing required multipart file field "${fieldName}"`));
        return;
      }
      next();
      return;
    }

    upload(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            next(new AppError(413, 'VALIDATION_ERROR', 'Uploaded file exceeds maximum size limit'));
            return;
          }
          next(new ValidationError(err.message));
          return;
        }
        next(err);
        return;
      }
      if (required && !req.file) {
        next(new ValidationError(`Missing required file field "${fieldName}"`));
        return;
      }
      next();
    });
  };
}
