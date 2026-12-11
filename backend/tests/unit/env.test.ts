import { parseEnv } from '../../src/config/env';

const BASE_ENV = {
  NODE_ENV: 'development',
  PORT: '4000',
  DATABASE_URL: 'postgresql://user:pw@localhost:5432/hello_campus_dev',
  CORS_ORIGINS: 'http://localhost:8081',
  JWT_ACCESS_SECRET: 'dev-access-secret-minimum-32-characters-long',
  JWT_REFRESH_SECRET: 'dev-refresh-secret-minimum-32-characters-long',
};

const PROD_BASE_ENV = {
  NODE_ENV: 'production',
  PORT: '4000',
  DATABASE_URL: 'postgresql://user:pw@db.example.com:5432/hello_campus_prod?sslmode=require',
  CORS_ORIGINS: 'https://admin.campus.edu',
  JWT_ACCESS_SECRET: 'X9qL2mP8vR4tK7wN1zB5cH3jF6yD0sA!@#',
  JWT_REFRESH_SECRET: 'M4pT9xW2kR7nQ5vL8bC1hJ6dZ3fG0sE$%^',
};

describe('parseEnv', () => {
  it('parses valid environment configuration with defaults', () => {
    const parsed = parseEnv(BASE_ENV);
    expect(parsed.nodeEnv).toBe('development');
    expect(parsed.host).toBe('0.0.0.0');
    expect(parsed.port).toBe(4000);
    expect(parsed.trustProxy).toBe(1);
    expect(parsed.storageProvider).toBe('local');
    expect(parsed.corsOrigins).toEqual(['http://localhost:8081']);
    expect(parsed.jwtRefreshTtlDays).toBe(7);
  });

  it('allows overriding default 0.0.0.0 host when HOST is specified', () => {
    const parsed = parseEnv({ ...BASE_ENV, HOST: '127.0.0.1' });
    expect(parsed.host).toBe('127.0.0.1');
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

  it('enforces strong non-placeholder JWT secrets, https CORS origins, and R2 settings in production', () => {
    expect(parseEnv(PROD_BASE_ENV).corsOrigins).toEqual(['https://admin.campus.edu']);

    expect(() =>
      parseEnv({
        ...PROD_BASE_ENV,
        CORS_ORIGINS: '*',
      })
    ).toThrow(/Wildcard "\*" CORS origin is forbidden in production/);

    expect(() =>
      parseEnv({
        ...PROD_BASE_ENV,
        CORS_ORIGINS: 'http://admin.campus.edu',
      })
    ).toThrow(/must be exact https:\/\/ origins/);

    expect(() =>
      parseEnv({
        ...PROD_BASE_ENV,
        JWT_ACCESS_SECRET: 'change-me-please-make-this-32-chars-minimum',
      })
    ).toThrow(/strong non-placeholder secret in production/);

    expect(() =>
      parseEnv({
        ...PROD_BASE_ENV,
        STORAGE_PROVIDER: 'r2',
        R2_ENDPOINT: 'http://insecure.r2.example.com',
      })
    ).toThrow(/R2_ENDPOINT must be a valid https:\/\//);
  });

  it('parses FCM environment variables with newline normalization and base64 JSON safely', () => {
    expect(parseEnv(BASE_ENV).fcm).toEqual({ enabled: false });
    expect(parseEnv({ ...BASE_ENV, FCM_ENABLED: 'true' }).fcm).toEqual({ enabled: true });

    const withKey = parseEnv({
      ...PROD_BASE_ENV,
      FCM_ENABLED: 'true',
      FIREBASE_PROJECT_ID: 'demo-project',
      FIREBASE_CLIENT_EMAIL: 'fcm@demo-project.iam.gserviceaccount.com',
      FIREBASE_PRIVATE_KEY: 'line1\\nline2',
    });
    expect(withKey.fcm).toEqual({
      enabled: true,
      projectId: 'demo-project',
      clientEmail: 'fcm@demo-project.iam.gserviceaccount.com',
      privateKey: 'line1\nline2',
    });

    const encoded = Buffer.from(
      JSON.stringify({
        project_id: 'b64-proj',
        client_email: 'b64@proj.iam.gserviceaccount.com',
        private_key: 'b64-line1\\nb64-line2',
      })
    ).toString('base64');
    const withB64 = parseEnv({
      ...PROD_BASE_ENV,
      FCM_ENABLED: 'true',
      FIREBASE_SERVICE_ACCOUNT_JSON_BASE64: encoded,
    });
    expect(withB64.fcm).toEqual({
      enabled: true,
      projectId: 'b64-proj',
      clientEmail: 'b64@proj.iam.gserviceaccount.com',
      privateKey: 'b64-line1\nb64-line2',
    });

    expect(() =>
      parseEnv({
        ...PROD_BASE_ENV,
        FCM_ENABLED: 'true',
        FIREBASE_SERVICE_ACCOUNT_JSON_BASE64: 'not-valid-base64-json',
      })
    ).toThrow(/FIREBASE_SERVICE_ACCOUNT_JSON_BASE64/);
  });
});
