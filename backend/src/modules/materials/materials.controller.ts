import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError, ValidationError } from '../../errors/AppError';
import type { CreateMaterialBody } from './materials.schema';
import type { MaterialsService } from './materials.service';

export function createMaterialsController(service: MaterialsService) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const courseCode =
          typeof req.query.courseCode === 'string' ? req.query.courseCode : undefined;
        const materials = await service.listMaterials(req.authUser, courseCode);
        res.status(200).json({ materials });
      } catch (err) {
        next(err);
      }
    },

    upload: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        if (!req.file) throw new ValidationError('Missing required file upload');
        const material = await service.uploadMaterial(
          req.authUser,
          req.body as CreateMaterialBody,
          req.file
        );
        res.status(201).json({ material });
      } catch (err) {
        next(err);
      }
    },
  };
}
