import { assertSafeTestDatabaseUrl } from '../../src/config/dbGuard';

describe('assertSafeTestDatabaseUrl', () => {
  const prevNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = prevNodeEnv;
  });

  it('rejects missing TEST_DATABASE_URL', () => {
    expect(() => assertSafeTestDatabaseUrl(undefined)).toThrow(/TEST_DATABASE_URL is required/);
  });

  it('rejects TEST_DATABASE_URL matching DATABASE_URL', () => {
    const url = 'postgresql://u:p@ep-dev-pooler.neon.tech/neondb?sslmode=require';
    expect(() => assertSafeTestDatabaseUrl(url, url)).toThrow(/must differ from DATABASE_URL/);
  });

  it('rejects production-looking hosts or database names', () => {
    expect(() =>
      assertSafeTestDatabaseUrl(
        'postgresql://u:p@ep-prod-cluster.neon.tech/campus_db?sslmode=require'
      )
    ).toThrow(/production-like/);

    expect(() =>
      assertSafeTestDatabaseUrl(
        'postgresql://u:p@ep-branch.neon.tech/campus_production?sslmode=require'
      )
    ).toThrow(/production-like/);
  });

  it('rejects when NODE_ENV=production', () => {
    process.env.NODE_ENV = 'production';
    expect(() =>
      assertSafeTestDatabaseUrl('postgresql://u:p@ep-test.neon.tech/neondb_test?sslmode=require')
    ).toThrow(/NODE_ENV=production/);
  });

  it('accepts an isolated Neon test URL distinct from DATABASE_URL', () => {
    process.env.NODE_ENV = 'test';
    const testUrl = 'postgresql://u:p@ep-test-branch.neon.tech/neondb_test?sslmode=require';
    const devUrl = 'postgresql://u:p@ep-dev-branch.neon.tech/neondb_dev?sslmode=require';
    expect(assertSafeTestDatabaseUrl(testUrl, devUrl)).toBe(testUrl);
  });
});
