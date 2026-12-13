import { type RequestHandler, Router } from 'express';

import { requireAnyPermission, requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import type { createTimetablesController } from './timetables.controller';
import {
  classIdParamSchema,
  myTimetableQuerySchema,
  saveDraftSchema,
  termQuerySchema,
  timetableIdParamSchema,
  upsertTimetableConfigSchema,
} from './timetables.schema';

export function createTimetablesRoutes(
  controller: ReturnType<typeof createTimetablesController>,
  deps: { readonly requireAuth: RequestHandler }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get(
    '/me',
    requirePermissions('timetable:read_published'),
    validateRequest({ query: myTimetableQuerySchema }),
    controller.getMine
  );

  router.get(
    '/classes/:classId',
    requirePermissions('timetable:read_published'),
    validateRequest({ params: classIdParamSchema, query: termQuerySchema }),
    controller.getPublishedClass
  );
  router.get(
    '/classes/:classId/config',
    requirePermissions('timetable:read_published'),
    validateRequest({ params: classIdParamSchema }),
    controller.getConfig
  );
  router.put(
    '/classes/:classId/config',
    requirePermissions('timetable:manage'),
    validateRequest({ params: classIdParamSchema, body: upsertTimetableConfigSchema }),
    controller.upsertConfig
  );
  router.get(
    '/classes/:classId/draft',
    requireAnyPermission('timetable:read_all', 'timetable:manage'),
    validateRequest({ params: classIdParamSchema, query: termQuerySchema }),
    controller.getDraft
  );
  router.put(
    '/classes/:classId/draft',
    requirePermissions('timetable:manage'),
    validateRequest({ params: classIdParamSchema, body: saveDraftSchema }),
    controller.saveDraft
  );
  router.post(
    '/:timetableId/publish',
    requirePermissions('timetable:manage'),
    validateRequest({ params: timetableIdParamSchema }),
    controller.publish
  );
  router.get(
    '/classes/:classId/audit',
    requireAnyPermission('timetable:read_all', 'timetable:manage'),
    validateRequest({ params: classIdParamSchema }),
    controller.listAudits
  );
  router.get(
    '/classes/:classId/versions',
    requireAnyPermission('timetable:read_all', 'timetable:manage'),
    validateRequest({ params: classIdParamSchema }),
    controller.listVersions
  );

  return router;
}
