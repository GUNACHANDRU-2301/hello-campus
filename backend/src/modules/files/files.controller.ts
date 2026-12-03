import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import type { FilesService } from './files.service';

export function createFilesController(service: FilesService) {
  return {
    download: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const file = await service.openAuthorizedDownload(req.authUser, String(req.params.fileId));
        res.setHeader('Content-Type', file.mimeType);
        res.setHeader('Content-Length', String(file.sizeBytes));
        res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');

        file.stream.on('error', (err: Error) => {
          if (!res.headersSent) next(err);
          else res.destroy(err);
        });
        file.stream.pipe(res);
      } catch (err) {
        next(err);
      }
    },
  };
}
