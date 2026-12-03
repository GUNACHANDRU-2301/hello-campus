import { type RequestHandler, Router } from 'express';

import { requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import { createSingleFileUploadMiddleware } from '../files/uploadMiddleware';
import type { createAssignmentsController } from './assignments.controller';
import {
  assignmentIdParamSchema,
  commentsQuerySchema,
  createAssignmentBodySchema,
  createCommentBodySchema,
} from './assignments.schema';

export function createAssignmentsRoutes(
  controller: ReturnType<typeof createAssignmentsController>,
  deps: { readonly requireAuth: RequestHandler; readonly maxUploadBytes: number }
): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get('/', requirePermissions('assignment:read'), controller.list);
  router.get(
    '/pending-reviews',
    requirePermissions('assignment:write'),
    controller.listPendingReviews
  );

  router.post(
    '/',
    requirePermissions('assignment:write'),
    createSingleFileUploadMiddleware('file', deps.maxUploadBytes, false),
    validateRequest({ body: createAssignmentBodySchema }),
    controller.create
  );

  router.post(
    '/:assignmentId/submit',
    requirePermissions('assignment:submit'),
    validateRequest({ params: assignmentIdParamSchema }),
    createSingleFileUploadMiddleware('file', deps.maxUploadBytes, true),
    controller.submit
  );

  router.get(
    '/:assignmentId/submissions',
    requirePermissions('assignment:write'),
    validateRequest({ params: assignmentIdParamSchema }),
    controller.listSubmissions
  );

  router.get(
    '/:assignmentId/comments',
    requirePermissions('assignment:read'),
    validateRequest({ params: assignmentIdParamSchema, query: commentsQuerySchema }),
    controller.listComments
  );

  router.post(
    '/:assignmentId/comments',
    requirePermissions('assignment:read'),
    validateRequest({ params: assignmentIdParamSchema, body: createCommentBodySchema }),
    controller.postComment
  );

  return router;
}
