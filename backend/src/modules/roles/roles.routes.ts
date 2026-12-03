import { type RequestHandler, Router } from 'express';

import { requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import type { createRolesController } from './roles.controller';
import { assignRoleSchema, createRoleSchema } from './roles.schema';

export function createRolesRoutes(
  controller: ReturnType<typeof createRolesController>,
  deps: { readonly requireAuth: RequestHandler }
): Router {
  const router = Router();

  router.use(deps.requireAuth);
  router.get('/', requirePermissions('roles:read'), controller.list);
  router.post(
    '/',
    requirePermissions('roles:write'),
    validateRequest({ body: createRoleSchema }),
    controller.create
  );
  router.post(
    '/assign',
    requirePermissions('roles:assign'),
    validateRequest({ body: assignRoleSchema }),
    controller.assign
  );

  return router;
}
