const PROD_HOST_OR_DB_PATTERN = /(^|[.\-_])(prod|production|live|primary)([.\-_]|$)/i;

/**
 * Validates that DB tests target an isolated non-production TEST_DATABASE_URL
 * distinct from the primary DATABASE_URL.
 */
export function assertSafeTestDatabaseUrl(
  testDatabaseUrl: string | undefined,
  primaryDatabaseUrl?: string
): string {
  const candidate = testDatabaseUrl?.trim();
  if (!candidate) {
    throw new Error(
      'TEST_DATABASE_URL is required for DB tests. Refusing to fall back to DATABASE_URL.'
    );
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run DB tests while NODE_ENV=production.');
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('TEST_DATABASE_URL is not a valid PostgreSQL connection URL.');
  }

  if (!parsed.protocol.startsWith('postgres')) {
    throw new Error('TEST_DATABASE_URL must use postgresql:// or postgres:// scheme.');
  }

  if (primaryDatabaseUrl && candidate === primaryDatabaseUrl.trim()) {
    throw new Error(
      'TEST_DATABASE_URL must differ from DATABASE_URL. Refusing to run DB tests against dev database.'
    );
  }

  const dbName = parsed.pathname.replace(/^\/+/, '');
  if (PROD_HOST_OR_DB_PATTERN.test(parsed.hostname) || PROD_HOST_OR_DB_PATTERN.test(dbName)) {
    throw new Error(
      `Refusing to run DB tests against production-like host or database (${parsed.hostname}/${dbName}).`
    );
  }

  return candidate;
}
