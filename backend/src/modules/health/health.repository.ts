import type { PrismaClient } from '@prisma/client';

export interface HealthRepository {
  pingDatabase(): Promise<boolean>;
}

/** Prisma-backed database connectivity check for readiness probes. */
export function createHealthRepository(prisma: PrismaClient): HealthRepository {
  return {
    async pingDatabase(): Promise<boolean> {
      try {
        await prisma.$queryRaw`SELECT 1`;
        return true;
      } catch {
        return false;
      }
    },
  };
}
