import type { NextFunction, Request, Response } from 'express';

import type { HealthService } from './health.service';

export function createHealthController(service: HealthService) {
  return {
    getHealth: (_req: Request, res: Response): void => {
      res.status(200).json(service.getLiveness());
    },

    getReady: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await service.getReadiness();
        res.status(result.statusCode).json(result.body);
      } catch (err) {
        next(err);
      }
    },
  };
}
