import { parseEnv } from '../../src/config/env';

const BASE_ENV = {
  NODE_ENV: 'development',
  PORT: '4000',
  DATABASE_URL: 'postgresql://user:pw@localhost:5432/hello_campus_dev',
  CORS_ORIGINS: 'http://localhost:8081',
  JWT_ACCESS_SECRET: 'dev-access-secret-minimum-32-characters-long',
  JWT_REFRESH_SECRET: 'dev-refresh-secret-minimum-32-characters-long',
};

describe('parseEnv', () => {
  it('parses valid environment configuration with defaults', () => {
    const parsed = parseEnv(BASE_ENV);
    expect(parsed.nodeEnv).toBe('development');
    expect(parsed.port).toBe(4000);
    expect(parsed.corsOrigins).toEqual(['http://localhost:8081']);
    expect(parsed.jwtRefreshTtlDays).toBe(7);
  });

  it('rejects missing DATABASE_URL and short JWT secrets', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        JWT_ACCESS_SECRET: 'short',
        JWT_REFRESH_SECRET: 'short',
      })
    ).toThrow(/Invalid environment configuration/);
  });

  it('rejects identical JWT access and refresh secrets', () => {
    expect(() =>
      parseEnv({
        ...BASE_ENV,
        JWT_REFRESH_SECRET: BASE_ENV.JWT_ACCESS_SECRET,
      })
    ).toThrow(/JWT_REFRESH_SECRET must differ from JWT_ACCESS_SECRET/);
  });

  it('forbids wildcard CORS origin in production', () => {
    expect(() =>
      parseEnv({
        ...BASE_ENV,
        NODE_ENV: 'production',
        CORS_ORIGINS: '*',
      })
    ).toThrow(/Wildcard "\*" CORS origin is forbidden in production/);
  });
});
