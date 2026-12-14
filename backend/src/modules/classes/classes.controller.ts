import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import type { CreateClassInput, UpdateClassInput } from './classes.schema';
import type { ClassesService } from './classes.service';

export function createClassesController(service: ClassesService) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const classes = await service.list(req.authUser, req.query);
        res.status(200).json({ classes });
      } catch (err) {
        next(err);
      }
    },

    getById: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const classSection = await service.getById(req.authUser, String(req.params.id));
        res.status(200).json({ class: classSection });
      } catch (err) {
        next(err);
      }
    },

    getDependencies: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const dependencies = await service.getDependencies(req.authUser, String(req.params.id));
        res.status(200).json({ dependencies });
      } catch (err) {
        next(err);
      }
    },

    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const classSection = await service.create(req.authUser, req.body as CreateClassInput);
        res.status(201).json({ class: classSection });
      } catch (err) {
        next(err);
      }
    },

    update: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const classSection = await service.update(
          req.authUser,
          String(req.params.id),
          req.body as UpdateClassInput,
          req.requestId
        );
        res.status(200).json({ class: classSection });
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
