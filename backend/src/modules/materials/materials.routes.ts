import { type RequestHandler, Router } from 'express';

import { requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import { createSingleFileUploadMiddleware } from '../files/uploadMiddleware';
import type { createMaterialsController } from './materials.controller';
import { createMaterialBodySchema, listMaterialsQuerySchema } from './materials.schema';

export function createMaterialsRoutes(
  controller: ReturnType<typeof createMaterialsController>,
  deps: { readonly requireAuth: RequestHandler; readonly maxUploadBytes: number }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get(
    '/',
    requirePermissions('material:read'),
    validateRequest({ query: listMaterialsQuerySchema }),
    controller.list
  );

  router.post(
    '/',
    requirePermissions('material:write'),
    createSingleFileUploadMiddleware('file', deps.maxUploadBytes, true),
    validateRequest({ body: createMaterialBodySchema }),
    controller.upload
  );

  return router;
}
