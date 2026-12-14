import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import {
  createEventBodySchema,
  listEventsQuerySchema,
  postponeEventBodySchema,
  statusReasonBodySchema,
  todayEventsQuerySchema,
  updateEventBodySchema,
} from './events.schema';
import type { EventsService } from './events.service';

interface MulterFileBag {
  readonly poster?: readonly Express.Multer.File[];
  readonly attachments?: readonly Express.Multer.File[];
}

export function createEventsController(service: EventsService) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const events = await service.listEvents(
          req.authUser,
          listEventsQuerySchema.parse(req.query)
        );
        res.status(200).json({ events });
      } catch (err) {
        next(err);
      }
    },

    today: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const events = await service.getTodayEvents(
          req.authUser,
          todayEventsQuerySchema.parse(req.query)
        );
        res.status(200).json({ events });
      } catch (err) {
        next(err);
      }
    },

    getById: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const event = await service.getEventById(req.authUser, String(req.params.eventId));
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    history: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const history = await service.listEventHistory(req.authUser, String(req.params.eventId));
        res.status(200).json({ history });
      } catch (err) {
        next(err);
      }
    },

    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const bag = (req.files as MulterFileBag | undefined) ?? {};
        const event = await service.createEvent(
          req.authUser,
          createEventBodySchema.parse(req.body),
          bag.poster?.[0] ?? null,
          bag.attachments ?? []
        );
        res.status(201).json({ event });
      } catch (err) {
        next(err);
      }
    },

    update: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const bag = (req.files as MulterFileBag | undefined) ?? {};
        const event = await service.updateEvent(
          req.authUser,
          String(req.params.eventId),
          updateEventBodySchema.parse(req.body),
          bag.poster?.[0] ?? null,
          bag.attachments ?? []
        );
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    submit: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const event = await service.submitEvent(req.authUser, String(req.params.eventId));
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    approve: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const event = await service.approveEvent(req.authUser, String(req.params.eventId));
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    reject: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const event = await service.rejectEvent(
          req.authUser,
          String(req.params.eventId),
          statusReasonBodySchema.parse(req.body)
        );
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    publish: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const event = await service.publishEvent(req.authUser, String(req.params.eventId));
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    cancel: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const event = await service.cancelEvent(
          req.authUser,
          String(req.params.eventId),
          statusReasonBodySchema.parse(req.body)
        );
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    postpone: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const event = await service.postponeEvent(
          req.authUser,
          String(req.params.eventId),
          postponeEventBodySchema.parse(req.body)
        );
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    remove: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        await service.softDeleteEvent(req.authUser, String(req.params.eventId));
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  };
}
