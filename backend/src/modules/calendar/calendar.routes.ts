import { type RequestHandler, Router } from 'express';

import { requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import type { createCalendarController } from './calendar.controller';
import {
  calendarRangeQuerySchema,
  todayQuerySchema,
  upsertCalendarSchema,
} from './calendar.schema';

export function createCalendarRoutes(
  controller: ReturnType<typeof createCalendarController>,
  deps: { readonly requireAuth: RequestHandler }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get(
    '/today',
    requirePermissions('calendar:read'),
    validateRequest({ query: todayQuerySchema }),
    controller.getToday
  );
  router.get(
    '/',
    requirePermissions('calendar:read'),
    validateRequest({ query: calendarRangeQuerySchema }),
    controller.list
  );
  router.put(
    '/',
    requirePermissions('calendar:write'),
    validateRequest({ body: upsertCalendarSchema }),
    controller.upsert
  );

  return router;
}
