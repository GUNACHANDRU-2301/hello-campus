import type { PrismaClient } from '@prisma/client';

import { assertValidSuperAdminSeedInput, seedRbacAndSuperAdmin } from '../../prisma/seed';
import { seedDevSampleData } from '../../prisma/seedDev';
import { assertSafeDevSeedEnvironment } from '../../prisma/seedDevGuard';

describe('seed:dev & seed:super-admin production guards', () => {
  const originalEnv = process.env.NODE_ENV;
  const originalUrl = process.env.DATABASE_URL;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
  });

  it('refuses NODE_ENV=production and production-like DB hostnames or names', () => {
    expect(() =>
      assertSafeDevSeedEnvironment('production', 'postgresql://u:p@dev.neon.tech/neondb')
    ).toThrow(/NODE_ENV=production/);

    expect(() =>
      assertSafeDevSeedEnvironment('development', 'postgresql://u:p@prod-db.neon.tech/neondb')
    ).toThrow(/production-like/);

    expect(() =>
      assertSafeDevSeedEnvironment('development', 'postgresql://u:p@ep-dev.neon.tech/production')
    ).toThrow(/production-like/);
  });

  it('blocks programmatic seedDevSampleData execution when NODE_ENV=production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://u:p@dev.neon.tech/neondb';
    const unusedPrisma = {} as PrismaClient;
    await expect(seedDevSampleData(unusedPrisma, 'DemoPassword!123')).rejects.toThrow(
      /NODE_ENV=production/
    );
  });

  it('rejects demo @campus.edu emails and weak/placeholder passwords for seed:super-admin in production', async () => {
    expect(() =>
      assertValidSuperAdminSeedInput(
        { email: 'admin@campus.edu', password: 'StrongReal!Pass987', fullName: 'SA' },
        'production'
      )
    ).toThrow(/placeholder\/demo/);

    expect(() =>
      assertValidSuperAdminSeedInput(
        { email: 'ops@college.ac.in', password: 'DevSeed-Password123', fullName: 'SA' },
        'production'
      )
    ).toThrow(/placeholder\/demo/);

    process.env.NODE_ENV = 'production';
    const unusedPrisma = {} as PrismaClient;
    await expect(
      seedRbacAndSuperAdmin(unusedPrisma, {
        email: 'admin@campus.edu',
        password: 'StrongReal!Pass987',
        fullName: 'SA',
      })
    ).rejects.toThrow(/placeholder\/demo/);
  });

  it('allows development environments targeting non-production hosts and strong prod super admin', () => {
    expect(() =>
      assertSafeDevSeedEnvironment('development', 'postgresql://u:p@ep-dev-123.neon.tech/neondb')
    ).not.toThrow();

    expect(() =>
      assertValidSuperAdminSeedInput(
        { email: 'ops@college.ac.in', password: 'V8m!kL2pQ9xR4tW7zN', fullName: 'SA' },
        'production'
      )
    ).not.toThrow();
  });
});
