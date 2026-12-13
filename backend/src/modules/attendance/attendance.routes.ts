import { type RequestHandler, Router } from 'express';

import { requireAnyPermission, requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import type { createAttendanceController } from './attendance.controller';
import {
  attendanceDateQuerySchema,
  classIdParamSchema,
  slotIdParamSchema,
  submitAttendanceSchema,
} from './attendance.schema';

export function createAttendanceRoutes(
  controller: ReturnType<typeof createAttendanceController>,
  deps: { readonly requireAuth: RequestHandler }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get('/me/summary', requirePermissions('attendance:read_own'), controller.getMySummary);
  router.get(
    '/low-attendance',
    requireAnyPermission('attendance:mark', 'attendance:correct'),
    controller.getLowAttendance
  );

  router.get(
    '/today-sessions',
    requirePermissions('attendance:mark'),
    validateRequest({ query: attendanceDateQuerySchema }),
    controller.getTodaySessions
  );

  router.get(
    '/slots/:slotId/roster',
    requireAnyPermission('attendance:mark', 'attendance:correct'),
    validateRequest({ params: slotIdParamSchema, query: attendanceDateQuerySchema }),
    controller.getSlotRoster
  );

  router.post(
    '/slots/:slotId/submit',
    requireAnyPermission('attendance:mark', 'attendance:correct'),
    validateRequest({ params: slotIdParamSchema, body: submitAttendanceSchema }),
    controller.submitSlot
  );

  router.get(
    '/classes/:classId/audit',
    requirePermissions('attendance:correct'),
    validateRequest({ params: classIdParamSchema }),
    controller.listClassAudits
  );

  return router;
}
