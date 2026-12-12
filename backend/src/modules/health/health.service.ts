import type { AppEnv } from '../../config/env';
import type { HealthRepository } from './health.repository';
import type { HealthResponseDto } from './health.schema';

export interface HealthService {
  getLiveness(): HealthResponseDto;
  getReadiness(): Promise<{ readonly statusCode: number; readonly body: HealthResponseDto }>;
}

/** Provides liveness (event loop) and readiness (PostgreSQL ping) diagnostics. */
export function createHealthService(
  repo: HealthRepository,
  env: Pick<AppEnv, 'nodeEnv'>,
  onDatabaseReady?: () => void
): HealthService {
  return {
    getLiveness(): HealthResponseDto {
      return {
        status: 'ok',
        service: 'hello-campus-backend',
        environment: env.nodeEnv,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      };
    },
    async getReadiness() {
      const dbUp = await repo.pingDatabase();
      if (dbUp) {
        onDatabaseReady?.();
      }
      return {
        statusCode: dbUp ? 200 : 503,
        body: {
          status: dbUp ? 'ready' : 'degraded',
          service: 'hello-campus-backend',
          database: dbUp ? 'up' : 'down',
          timestamp: new Date().toISOString(),
        },
      };
    },
  };
}
