import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import type { AssignRoleInput, CreateRoleInput } from './roles.schema';
import type { RolesService } from './roles.service';

export function createRolesController(service: RolesService) {
  return {
    list: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const roles = await service.listRoles();
        res.status(200).json({ roles });
      } catch (err) {
        next(err);
      }
    },

    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const role = await service.createRole(req.body as CreateRoleInput);
        res.status(201).json({ role });
      } catch (err) {
        next(err);
      }
    },

    assign: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const assignment = await service.assignRole(req.authUser.id, req.body as AssignRoleInput);
        res.status(200).json({ assignment });
      } catch (err) {
        next(err);
      }
    },
  };
}
