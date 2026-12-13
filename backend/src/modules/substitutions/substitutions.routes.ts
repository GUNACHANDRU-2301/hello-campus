import { type RequestHandler, Router } from 'express';

import { requireAnyPermission } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import type { createSubstitutionsController } from './substitutions.controller';
import {
  createSubstitutionBodySchema,
  listSubstitutionsQuerySchema,
  substitutionIdParamSchema,
} from './substitutions.schema';

export function createSubstitutionsRoutes(
  controller: ReturnType<typeof createSubstitutionsController>,
  deps: { readonly requireAuth: RequestHandler }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get(
    '/',
    requireAnyPermission('timetable:manage', 'timetable:read_all', 'attendance:correct'),
    validateRequest({ query: listSubstitutionsQuerySchema }),
    controller.list
  );

  router.post(
    '/',
    requireAnyPermission('timetable:manage', 'attendance:correct'),
    validateRequest({ body: createSubstitutionBodySchema }),
    controller.create
  );

  router.delete(
    '/:substitutionId',
    requireAnyPermission('timetable:manage', 'attendance:correct'),
    validateRequest({ params: substitutionIdParamSchema }),
    controller.cancel
  );

  return router;
}
