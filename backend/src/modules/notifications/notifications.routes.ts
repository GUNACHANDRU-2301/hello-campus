import { type RequestHandler, Router } from 'express';

import { requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import type { createNotificationsController } from './notifications.controller';
import { listNotificationsQuerySchema, notificationIdParamSchema } from './notifications.schema';
import type { createPushDevicesController } from './pushDevices.controller';
import {
  refreshDeviceTokenSchema,
  registerDeviceTokenSchema,
  unregisterDeviceTokenSchema,
  updateNotificationPreferencesSchema,
} from './pushDevices.schema';

export function createNotificationsRoutes(
  controller: ReturnType<typeof createNotificationsController>,
  deps: {
    readonly requireAuth: RequestHandler;
    readonly pushDevicesController?: ReturnType<typeof createPushDevicesController>;
  }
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

  if (deps.pushDevicesController) {
    router.get(
      '/preferences',
      requirePermissions('notification:read'),
      deps.pushDevicesController.getPreferences
    );
    router.put(
      '/preferences',
      requirePermissions('notification:read'),
      validateRequest({ body: updateNotificationPreferencesSchema }),
      deps.pushDevicesController.updatePreferences
    );
    router.post(
      '/devices',
      requirePermissions('fcm:register'),
      validateRequest({ body: registerDeviceTokenSchema }),
      deps.pushDevicesController.registerDevice
    );
    router.post(
      '/devices/refresh',
      requirePermissions('fcm:register'),
      validateRequest({ body: refreshDeviceTokenSchema }),
      deps.pushDevicesController.refreshDevice
    );
    router.post(
      '/devices/unregister',
      requirePermissions('fcm:register'),
      validateRequest({ body: unregisterDeviceTokenSchema }),
      deps.pushDevicesController.unregisterDevice
    );
    router.delete(
      '/devices',
      requirePermissions('fcm:register'),
      validateRequest({ body: unregisterDeviceTokenSchema }),
      deps.pushDevicesController.deleteDevice
    );
  }

  router.post(
    '/:notificationId/read',
    requirePermissions('notification:read'),
    validateRequest({ params: notificationIdParamSchema }),
    controller.markRead
  );

  return router;
}
