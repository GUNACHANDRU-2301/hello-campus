import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import type { SaveDraftInput, UpsertTimetableConfigInput } from './timetables.schema';
import type { TimetablesService } from './timetables.service';

export function createTimetablesController(service: TimetablesService) {
  return {
    getMine: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const dateStr = typeof req.query.date === 'string' ? req.query.date : undefined;
        const result = await service.getMyTimetable(req.authUser, dateStr);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    getPublishedClass: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const term =
          typeof req.query.academicTerm === 'string' ? req.query.academicTerm : undefined;
        const result = await service.getPublishedForClass(
          req.authUser,
          String(req.params.classId),
          term
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    getConfig: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const config = await service.getConfigForClass(req.authUser, String(req.params.classId));
        res.status(200).json({ config });
      } catch (err) {
        next(err);
      }
    },

    upsertConfig: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const config = await service.upsertConfig(
          req.authUser,
          String(req.params.classId),
          req.body as UpsertTimetableConfigInput
        );
        res.status(200).json({ config });
      } catch (err) {
        next(err);
      }
    },

    getDraft: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const term =
          typeof req.query.academicTerm === 'string' ? req.query.academicTerm : undefined;
        const draft = await service.getDraftForClass(
          req.authUser,
          String(req.params.classId),
          term
        );
        res.status(200).json({ draft });
      } catch (err) {
        next(err);
      }
    },

    saveDraft: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const draft = await service.saveDraft(
          req.authUser,
          String(req.params.classId),
          req.body as SaveDraftInput
        );
        res.status(200).json({ draft });
      } catch (err) {
        next(err);
      }
    },

    publish: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const timetable = await service.publish(req.authUser, String(req.params.timetableId));
        res.status(200).json({ timetable });
      } catch (err) {
        next(err);
      }
    },

    listAudits: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const audits = await service.listAuditLogs(req.authUser, String(req.params.classId));
        res.status(200).json({ audits });
      } catch (err) {
        next(err);
      }
    },

    listVersions: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const versions = await service.listClassVersions(req.authUser, String(req.params.classId));
        res.status(200).json({ versions });
      } catch (err) {
        next(err);
      }
    },
  };
}
