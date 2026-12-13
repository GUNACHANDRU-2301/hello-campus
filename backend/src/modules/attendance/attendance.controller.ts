import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import type { SubmitAttendanceInput } from './attendance.schema';
import type { AttendanceService } from './attendance.service';

export function createAttendanceController(service: AttendanceService) {
  return {
    getMySummary: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const summary = await service.getMyStudentSummary(req.authUser);
        res.status(200).json(summary);
      } catch (err) {
        next(err);
      }
    },

    getLowAttendance: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const students = await service.getLowAttendance(req.authUser);
        res.status(200).json({ students });
      } catch (err) {
        next(err);
      }
    },

    getTodaySessions: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const date = typeof req.query.date === 'string' ? req.query.date : undefined;
        const result = await service.getTodaySessions(req.authUser, date);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    getSlotRoster: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const date = typeof req.query.date === 'string' ? req.query.date : undefined;
        const roster = await service.getSlotRoster(req.authUser, String(req.params.slotId), date);
        res.status(200).json(roster);
      } catch (err) {
        next(err);
      }
    },

    submitSlot: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const result = await service.submitSlotAttendance(
          req.authUser,
          String(req.params.slotId),
          req.body as SubmitAttendanceInput
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    listClassAudits: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const audits = await service.listClassAudits(req.authUser, String(req.params.classId));
        res.status(200).json({ audits });
      } catch (err) {
        next(err);
      }
    },
  };
}
