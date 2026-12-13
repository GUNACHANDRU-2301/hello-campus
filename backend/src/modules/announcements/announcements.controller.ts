import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import {
  type CreateAnnouncementBody,
  type UpdateAnnouncementBody,
  listAnnouncementsQuerySchema,
} from './announcements.schema';
import type { AnnouncementsService } from './announcements.service';

export function createAnnouncementsController(service: AnnouncementsService) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const announcements = await service.listAnnouncements(
          req.authUser,
          listAnnouncementsQuerySchema.parse(req.query)
        );
        res.status(200).json({ announcements });
      } catch (err) {
        next(err);
      }
    },

    getById: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const announcement = await service.getAnnouncementById(
          req.authUser,
          String(req.params.announcementId)
        );
        res.status(200).json({ announcement });
      } catch (err) {
        next(err);
      }
    },

    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const filesRecord =
          req.files && !Array.isArray(req.files)
            ? (req.files as Record<string, Express.Multer.File[]>)
            : null;
        const imageFiles = Array.isArray(req.files) ? req.files : (filesRecord?.images ?? []);
        const attachmentFiles = filesRecord?.attachments ?? [];
        const announcement = await service.createAnnouncement(
          req.authUser,
          req.body as CreateAnnouncementBody,
          imageFiles.map((f) => ({ buffer: f.buffer, originalname: f.originalname })),
          attachmentFiles.map((f) => ({ buffer: f.buffer, originalname: f.originalname }))
        );
        res.status(201).json({ announcement });
      } catch (err) {
        next(err);
      }
    },

    update: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const announcement = await service.updateAnnouncement(
          req.authUser,
          String(req.params.announcementId),
          req.body as UpdateAnnouncementBody
        );
        res.status(200).json({ announcement });
      } catch (err) {
        next(err);
      }
    },

    remove: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        await service.softDeleteAnnouncement(req.authUser, String(req.params.announcementId));
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },

    markRead: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        await service.markAsRead(req.authUser, String(req.params.announcementId));
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  };
}
