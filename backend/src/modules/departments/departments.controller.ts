import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import type { CreateDepartmentInput, UpdateDepartmentInput } from './departments.schema';
import type { DepartmentsService } from './departments.service';

export function createDepartmentsController(service: DepartmentsService) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const departments = await service.listForUser(req.authUser);
        res.status(200).json({ departments });
      } catch (err) {
        next(err);
      }
    },

    getById: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const department = await service.getByIdForUser(req.authUser, String(req.params.id));
        res.status(200).json({ department });
      } catch (err) {
        next(err);
      }
    },

    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const department = await service.create(req.authUser, req.body as CreateDepartmentInput);
        res.status(201).json({ department });
      } catch (err) {
        next(err);
      }
    },

    update: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const department = await service.update(
          req.authUser,
          String(req.params.id),
          req.body as UpdateDepartmentInput
        );
        res.status(200).json({ department });
      } catch (err) {
        next(err);
      }
    },

    remove: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const result = await service.remove(req.authUser, String(req.params.id), req.requestId);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  };
}
