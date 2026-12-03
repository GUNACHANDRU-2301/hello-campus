import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import type { CreateUserInput } from './users.schema';
import type { UsersService } from './users.service';

export function createUsersController(service: UsersService) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const users = await service.list(req.authUser, req.query);
        res.status(200).json({ users });
      } catch (err) {
        next(err);
      }
    },

    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const user = await service.create(req.authUser, req.body as CreateUserInput);
        res.status(201).json({ user });
      } catch (err) {
        next(err);
      }
    },
  };
}
