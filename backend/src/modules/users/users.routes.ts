import { type RequestHandler, Router } from 'express';

import { requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import type { createUsersController } from './users.controller';
import { createUserSchema, listUsersQuerySchema } from './users.schema';

export function createUsersRoutes(
  controller: ReturnType<typeof createUsersController>,
  deps: { readonly requireAuth: RequestHandler }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get(
    '/',
    requirePermissions('users:read'),
    validateRequest({ query: listUsersQuerySchema }),
    controller.list
  );
  router.post(
    '/',
    requirePermissions('users:write'),
    validateRequest({ body: createUserSchema }),
    controller.create
  );

  return router;
}
