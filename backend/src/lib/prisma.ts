import { PrismaClient } from '@prisma/client';

let sharedPrisma: PrismaClient | null = null;

/** Returns a lazily created PrismaClient instance bound to current DATABASE_URL. */
export function getPrismaClient(databaseUrl?: string): PrismaClient {
  if (!sharedPrisma) {
    sharedPrisma = new PrismaClient(
      databaseUrl ? { datasources: { db: { url: databaseUrl } } } : undefined
    );
  }
  return sharedPrisma;
}

export async function disconnectPrisma(): Promise<void> {
  if (sharedPrisma) {
    await sharedPrisma.$disconnect();
    sharedPrisma = null;
  }
}
