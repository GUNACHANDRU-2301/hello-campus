import { type RequestHandler, Router } from 'express';

import { requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import type { createNotificationsController } from './notifications.controller';
import { listNotificationsQuerySchema, notificationIdParamSchema } from './notifications.schema';

export function createNotificationsRoutes(
  controller: ReturnType<typeof createNotificationsController>,
  deps: { readonly requireAuth: RequestHandler }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get(
    '/',
    requirePermissions('notification:read'),
    validateRequest({ query: listNotificationsQuerySchema }),
    controller.list
  );

  router.post('/read-all', requirePermissions('notification:read'), controller.markAllRead);

  router.post(
    '/:notificationId/read',
    requirePermissions('notification:read'),
    validateRequest({ params: notificationIdParamSchema }),
    controller.markRead
  );

  return router;
}
