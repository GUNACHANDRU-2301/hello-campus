import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import { listNotificationsQuerySchema } from './notifications.schema';
import type { NotificationsService } from './notifications.service';

export function createNotificationsController(service: NotificationsService) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const result = await service.listOwnNotifications(
          req.authUser,
          listNotificationsQuerySchema.parse(req.query)
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    markRead: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        await service.markNotificationRead(req.authUser, String(req.params.notificationId));
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },

    markAllRead: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const result = await service.markAllNotificationsRead(req.authUser);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  };
}
