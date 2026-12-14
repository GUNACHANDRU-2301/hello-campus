import type { NextFunction, Request, RequestHandler, Response } from 'express';
import multer from 'multer';

import { AppError, ValidationError } from '../../errors/AppError';

function handleMulterError(err: unknown, maxFiles: number, next: NextFunction): void {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      next(new AppError(413, 'VALIDATION_ERROR', 'Uploaded file exceeds maximum size limit'));
      return;
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      next(new ValidationError(`Too many files uploaded (maximum ${maxFiles} allowed)`));
      return;
    }
    next(new ValidationError(err.message));
    return;
  }
  next(err);
}

/** Builds single-file memory multipart upload middleware with strict byte-size caps. */
export function createSingleFileUploadMiddleware(
  fieldName: string,
  maxUploadBytes: number,
  required = true
): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxUploadBytes, files: 1 },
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
        handleMulterError(err, 1, next);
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

/** Builds multi-file memory multipart upload middleware enforcing file-count and per-file byte caps. */
export function createMultiFileUploadMiddleware(
  fieldName: string,
  maxFiles: number,
  maxFileBytes: number
): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxFileBytes, files: maxFiles },
  }).array(fieldName, maxFiles);

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.is('multipart/form-data')) {
      next();
      return;
    }
    upload(req, res, (err: unknown) => {
      if (err) {
        handleMulterError(err, maxFiles, next);
        return;
      }
      next();
    });
  };
}

/** Accepts multipart announcement uploads with up to 3 carousel images and 5 attachments. */
export function createAnnouncementUploadMiddleware(
  maxImages: number,
  maxAttachments: number,
  maxAttachmentBytes: number
): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxAttachmentBytes, files: maxImages + maxAttachments },
  }).fields([
    { name: 'images', maxCount: maxImages },
    { name: 'attachments', maxCount: maxAttachments },
  ]);

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.is('multipart/form-data')) {
      next();
      return;
    }
    upload(req, res, (err: unknown) => {
      if (err) {
        const cap =
          err instanceof multer.MulterError && err.field === 'images'
            ? maxImages
            : err instanceof multer.MulterError && err.field === 'attachments'
              ? maxAttachments
              : maxImages + maxAttachments;
        handleMulterError(err, cap, next);
        return;
      }
      next();
    });
  };
}

/** Accepts multipart campus event uploads with optional single poster image and up to 5 attachments. */
export function createEventUploadMiddleware(
  maxAttachments: number,
  maxAttachmentBytes: number
): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxAttachmentBytes, files: 1 + maxAttachments },
  }).fields([
    { name: 'poster', maxCount: 1 },
    { name: 'attachments', maxCount: maxAttachments },
  ]);

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.is('multipart/form-data')) {
      next();
      return;
    }
    upload(req, res, (err: unknown) => {
      if (err) {
        const cap =
          err instanceof multer.MulterError && err.field === 'poster'
            ? 1
            : err instanceof multer.MulterError && err.field === 'attachments'
              ? maxAttachments
              : 1 + maxAttachments;
        handleMulterError(err, cap, next);
        return;
      }
      next();
    });
  };
}
