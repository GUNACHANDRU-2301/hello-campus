import { Router } from 'express';

import type { createHealthController } from './health.controller';

export function createHealthRoutes(controller: ReturnType<typeof createHealthController>): Router {
  const router = Router();
  router.get('/health', controller.getHealth);
  router.get('/ready', controller.getReady);
  return router;
}
