import { type RequestHandler, Router } from 'express';
import { z } from 'zod';

import { requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import type { createFilesController } from './files.controller';

const fileIdParamSchema = z.object({
  fileId: z.string().uuid(),
});

export function createFilesRoutes(
  controller: ReturnType<typeof createFilesController>,
  deps: { readonly requireAuth: RequestHandler }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get(
    '/:fileId/download',
    requirePermissions('file:download'),
    validateRequest({ params: fileIdParamSchema }),
    controller.download
  );

  return router;
}
