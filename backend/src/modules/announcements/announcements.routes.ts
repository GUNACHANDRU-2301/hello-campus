import { type RequestHandler, Router } from 'express';

import { requireAnyPermission, requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import {
  MAX_ANNOUNCEMENT_ATTACHMENT_BYTES,
  MAX_ANNOUNCEMENT_ATTACHMENTS,
} from '../files/announcementAttachmentValidator';
import { MAX_ANNOUNCEMENT_IMAGES } from '../files/imageValidator';
import { createAnnouncementUploadMiddleware } from '../files/uploadMiddleware';
import type { createAnnouncementsController } from './announcements.controller';
import {
  announcementIdParamSchema,
  createAnnouncementBodySchema,
  listAnnouncementsQuerySchema,
  updateAnnouncementBodySchema,
} from './announcements.schema';

const WRITE_PERMISSIONS = [
  'announcement:write_class',
  'announcement:write_department',
  'announcement:write_college',
] as const;

export function createAnnouncementsRoutes(
  controller: ReturnType<typeof createAnnouncementsController>,
  deps: { readonly requireAuth: RequestHandler }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get(
    '/',
    requirePermissions('announcement:read'),
    validateRequest({ query: listAnnouncementsQuerySchema }),
    controller.list
  );

  router.get(
    '/:announcementId',
    requirePermissions('announcement:read'),
    validateRequest({ params: announcementIdParamSchema }),
    controller.getById
  );

  router.post(
    '/',
    requireAnyPermission(...WRITE_PERMISSIONS),
    createAnnouncementUploadMiddleware(
      MAX_ANNOUNCEMENT_IMAGES,
      MAX_ANNOUNCEMENT_ATTACHMENTS,
      MAX_ANNOUNCEMENT_ATTACHMENT_BYTES
    ),
    validateRequest({ body: createAnnouncementBodySchema }),
    controller.create
  );

  router.patch(
    '/:announcementId',
    requireAnyPermission(...WRITE_PERMISSIONS),
    validateRequest({ params: announcementIdParamSchema, body: updateAnnouncementBodySchema }),
    controller.update
  );

  router.delete(
    '/:announcementId',
    requireAnyPermission(...WRITE_PERMISSIONS),
    validateRequest({ params: announcementIdParamSchema }),
    controller.remove
  );

  router.post(
    '/:announcementId/read',
    requirePermissions('announcement:read'),
    validateRequest({ params: announcementIdParamSchema }),
    controller.markRead
  );

  return router;
}
