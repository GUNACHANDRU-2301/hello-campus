import { type RequestHandler, Router } from 'express';

import { requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import type { createClassesController } from './classes.controller';
import {
  classIdParamsSchema,
  classQuerySchema,
  createClassSchema,
  updateClassSchema,
} from './classes.schema';

export function createClassesRoutes(
  controller: ReturnType<typeof createClassesController>,
  deps: { readonly requireAuth: RequestHandler }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get(
    '/',
    requirePermissions('classes:read'),
    validateRequest({ query: classQuerySchema }),
    controller.list
  );
  router.get(
    '/:id/dependencies',
    requirePermissions('classes:read'),
    validateRequest({ params: classIdParamsSchema }),
    controller.getDependencies
  );
  router.get(
    '/:id',
    requirePermissions('classes:read'),
    validateRequest({ params: classIdParamsSchema }),
    controller.getById
  );
  router.post(
    '/',
    requirePermissions('classes:write'),
    validateRequest({ body: createClassSchema }),
    controller.create
  );
  router.patch(
    '/:id',
    requirePermissions('classes:write'),
    validateRequest({ params: classIdParamsSchema, body: updateClassSchema }),
    controller.update
  );
  router.delete(
    '/:id',
    requirePermissions('classes:write'),
    validateRequest({ params: classIdParamsSchema }),
    controller.remove
  );

  return router;
}
