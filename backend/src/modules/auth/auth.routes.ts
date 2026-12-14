import { type RequestHandler, Router } from 'express';

import { validateRequest } from '../../middleware/validateRequest';
import type { createAuthController } from './auth.controller';
import { changePasswordSchema, loginSchema, logoutSchema, refreshSchema } from './auth.schema';

export function createAuthRoutes(
  controller: ReturnType<typeof createAuthController>,
  deps: {
    readonly requireAuth: RequestHandler;
    readonly authLimiter: RequestHandler;
    readonly refreshLimiter?: RequestHandler;
  }
): Router {
  const router = Router();
  const refreshRateLimit = deps.refreshLimiter ?? deps.authLimiter;

  router.post('/login', deps.authLimiter, validateRequest({ body: loginSchema }), controller.login);
  router.post(
    '/refresh',
    refreshRateLimit,
    validateRequest({ body: refreshSchema }),
    controller.refresh
  );
  router.post(
    '/logout',
    deps.requireAuth,
    validateRequest({ body: logoutSchema }),
    controller.logout
  );
  router.post(
    '/change-password',
    deps.requireAuth,
    deps.authLimiter,
    validateRequest({ body: changePasswordSchema }),
    controller.changePassword
  );
  router.get('/me', deps.requireAuth, controller.getMe);

  return router;
}
