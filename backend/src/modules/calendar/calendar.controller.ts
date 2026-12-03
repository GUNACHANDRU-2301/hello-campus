import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import type { TodayQueryInput, UpsertCalendarInput } from './calendar.schema';
import type { CalendarService } from './calendar.service';

export function createCalendarController(service: CalendarService) {
  return {
    getToday: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const q = req.query as TodayQueryInput;
        const calendarDay = await service.getToday(req.authUser, q.date);
        res.status(200).json({ calendarDay });
      } catch (err) {
        next(err);
      }
    },

    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const days = await service.list(req.authUser, req.query);
        res.status(200).json({ days });
      } catch (err) {
        next(err);
      }
    },

    upsert: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const calendarDay = await service.upsert(req.authUser, req.body as UpsertCalendarInput);
        res.status(200).json({ calendarDay });
      } catch (err) {
        next(err);
      }
    },
  };
}
