import { assertSafeDevSeedEnvironment } from '../../prisma/seedDevGuard';

describe('seed:dev production environment guard', () => {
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

  it('allows development environments targeting non-production hosts', () => {
    expect(() =>
      assertSafeDevSeedEnvironment('development', 'postgresql://u:p@ep-dev-123.neon.tech/neondb')
    ).not.toThrow();
  });
});
