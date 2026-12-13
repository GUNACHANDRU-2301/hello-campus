import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import {
  type CreateSubstitutionBody,
  listSubstitutionsQuerySchema,
} from './substitutions.schema';
import type { SubstitutionsService } from './substitutions.service';

export function createSubstitutionsController(service: SubstitutionsService) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const substitutions = await service.listSubstitutions(
          req.authUser,
          listSubstitutionsQuerySchema.parse(req.query)
        );
        res.status(200).json({ substitutions });
      } catch (err) {
        next(err);
      }
    },

    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const substitution = await service.createSubstitution(
          req.authUser,
          req.body as CreateSubstitutionBody
        );
        res.status(201).json({ substitution });
      } catch (err) {
        next(err);
      }
    },

    cancel: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const substitution = await service.cancelSubstitution(
          req.authUser,
          String(req.params.substitutionId)
        );
        res.status(200).json({ substitution });
      } catch (err) {
        next(err);
      }
    },
  };
}
