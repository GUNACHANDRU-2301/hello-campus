import { type RequestHandler, Router } from 'express';

import { requireAnyPermission, requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import {
  MAX_ANNOUNCEMENT_ATTACHMENT_BYTES,
  MAX_ANNOUNCEMENT_ATTACHMENTS,
} from '../files/announcementAttachmentValidator';
import { createEventUploadMiddleware } from '../files/uploadMiddleware';
import type { createEventsController } from './events.controller';
import {
  createEventBodySchema,
  eventIdParamSchema,
  listEventsQuerySchema,
  postponeEventBodySchema,
  statusReasonBodySchema,
  todayEventsQuerySchema,
  updateEventBodySchema,
} from './events.schema';

const WRITE_OR_SUBMIT_PERMISSIONS = [
  'event:submit',
  'event:manage_department',
  'event:manage_college',
] as const;

const MANAGE_PERMISSIONS = ['event:manage_department', 'event:manage_college'] as const;

export function createEventsRoutes(
  controller: ReturnType<typeof createEventsController>,
  deps: { readonly requireAuth: RequestHandler }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get(
    '/',
    requirePermissions('event:read'),
    validateRequest({ query: listEventsQuerySchema }),
    controller.list
  );

  router.get(
    '/today',
    requirePermissions('event:read'),
    validateRequest({ query: todayEventsQuerySchema }),
    controller.today
  );

  router.get(
    '/:eventId',
    requirePermissions('event:read'),
    validateRequest({ params: eventIdParamSchema }),
    controller.getById
  );

  router.get(
    '/:eventId/history',
    requireAnyPermission(...WRITE_OR_SUBMIT_PERMISSIONS),
    validateRequest({ params: eventIdParamSchema }),
    controller.history
  );

  router.post(
    '/',
    requireAnyPermission(...WRITE_OR_SUBMIT_PERMISSIONS),
    createEventUploadMiddleware(MAX_ANNOUNCEMENT_ATTACHMENTS, MAX_ANNOUNCEMENT_ATTACHMENT_BYTES),
    validateRequest({ body: createEventBodySchema }),
    controller.create
  );

  router.patch(
    '/:eventId',
    requireAnyPermission(...WRITE_OR_SUBMIT_PERMISSIONS),
    createEventUploadMiddleware(MAX_ANNOUNCEMENT_ATTACHMENTS, MAX_ANNOUNCEMENT_ATTACHMENT_BYTES),
    validateRequest({ params: eventIdParamSchema, body: updateEventBodySchema }),
    controller.update
  );

  router.post(
    '/:eventId/submit',
    requireAnyPermission(...WRITE_OR_SUBMIT_PERMISSIONS),
    validateRequest({ params: eventIdParamSchema }),
    controller.submit
  );

  router.post(
    '/:eventId/approve',
    requirePermissions('event:approve'),
    validateRequest({ params: eventIdParamSchema }),
    controller.approve
  );

  router.post(
    '/:eventId/reject',
    requirePermissions('event:approve'),
    validateRequest({ params: eventIdParamSchema, body: statusReasonBodySchema }),
    controller.reject
  );

  router.post(
    '/:eventId/publish',
    requireAnyPermission(...MANAGE_PERMISSIONS),
    validateRequest({ params: eventIdParamSchema }),
    controller.publish
  );

  router.post(
    '/:eventId/cancel',
    requireAnyPermission(...MANAGE_PERMISSIONS),
    validateRequest({ params: eventIdParamSchema, body: statusReasonBodySchema }),
    controller.cancel
  );

  router.post(
    '/:eventId/postpone',
    requireAnyPermission(...MANAGE_PERMISSIONS),
    validateRequest({ params: eventIdParamSchema, body: postponeEventBodySchema }),
    controller.postpone
  );

  router.delete(
    '/:eventId',
    requireAnyPermission(...WRITE_OR_SUBMIT_PERMISSIONS),
    validateRequest({ params: eventIdParamSchema }),
    controller.remove
  );

  return router;
}
