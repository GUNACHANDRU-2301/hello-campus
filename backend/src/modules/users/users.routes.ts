import { type RequestHandler, Router } from 'express';

import { requirePermissions } from '../../middleware/rbacMiddleware';
import { validateRequest } from '../../middleware/validateRequest';
import { createSingleFileUploadMiddleware } from '../files/uploadMiddleware';
import type { createUsersController } from './users.controller';
import { MAX_CSV_IMPORT_BYTES } from './users.csv';
import {
  bulkImportBodySchema,
  createUserSchema,
  importTemplateQuerySchema,
  listUsersQuerySchema,
  resetPasswordBodySchema,
  updateStudentSchema,
  userIdParamSchema,
} from './users.schema';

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

  router.get(
    '/import/template',
    requirePermissions('users:write'),
    validateRequest({ query: importTemplateQuerySchema }),
    controller.downloadImportTemplate
  );
  router.post(
    '/import/preview',
    requirePermissions('users:write'),
    createSingleFileUploadMiddleware('file', MAX_CSV_IMPORT_BYTES, true),
    validateRequest({ body: bulkImportBodySchema }),
    controller.previewImport
  );
  router.post(
    '/import/commit',
    requirePermissions('users:write'),
    createSingleFileUploadMiddleware('file', MAX_CSV_IMPORT_BYTES, true),
    validateRequest({ body: bulkImportBodySchema }),
    controller.commitImport
  );

  router.patch(
    '/:userId',
    requirePermissions('users:write'),
    validateRequest({ params: userIdParamSchema, body: updateStudentSchema }),
    controller.updateStudent
  );
  router.post(
    '/:userId/unlock',
    requirePermissions('users:write'),
    validateRequest({ params: userIdParamSchema }),
    controller.unlock
  );
  router.post(
    '/:userId/reset-password',
    requirePermissions('users:write'),
    validateRequest({ params: userIdParamSchema, body: resetPasswordBodySchema }),
    controller.resetPassword
  );
  router.post(
    '/:userId/deactivate',
    requirePermissions('users:write'),
    validateRequest({ params: userIdParamSchema }),
    controller.deactivate
  );
  router.post(
    '/:userId/reactivate',
    requirePermissions('users:write'),
    validateRequest({ params: userIdParamSchema }),
    controller.reactivate
  );

  return router;
}
