import { type RequestHandler, Router } from 'express';

import { requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import type { createDepartmentsController } from './departments.controller';
import {
  createDepartmentSchema,
  idParamsSchema,
  updateDepartmentSchema,
} from './departments.schema';

export function createDepartmentsRoutes(
  controller: ReturnType<typeof createDepartmentsController>,
  deps: { readonly requireAuth: RequestHandler }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get('/', requirePermissions('departments:read'), controller.list);
  router.get(
    '/:id',
    requirePermissions('departments:read'),
    validateRequest({ params: idParamsSchema }),
    controller.getById
  );
  router.post(
    '/',
    requirePermissions('departments:write'),
    validateRequest({ body: createDepartmentSchema }),
    controller.create
  );
  router.patch(
    '/:id',
    requirePermissions('departments:write'),
    validateRequest({ params: idParamsSchema, body: updateDepartmentSchema }),
    controller.update
  );
  router.delete(
    '/:id',
    requirePermissions('departments:write'),
    validateRequest({ params: idParamsSchema }),
    controller.remove
  );

  return router;
}
