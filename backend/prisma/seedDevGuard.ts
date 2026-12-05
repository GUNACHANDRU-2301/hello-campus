const PROD_HOST_OR_DB_PATTERN = /(^|[.\-_])(prod|production|live|primary)([.\-_]|$)/i;

/** Refuses dev sample seeding in production environments or against production-like DB hosts. */
export function assertSafeDevSeedEnvironment(
  nodeEnv: string | undefined = process.env.NODE_ENV,
  databaseUrl: string | undefined = process.env.DATABASE_URL
): void {
  if (nodeEnv === 'production') {
    throw new Error('Refusing to run npm run seed:dev while NODE_ENV=production.');
  }
  const candidate = databaseUrl?.trim();
  if (!candidate) return;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return;
  }
  const dbName = parsed.pathname.replace(/^\/+/, '');
  if (PROD_HOST_OR_DB_PATTERN.test(parsed.hostname) || PROD_HOST_OR_DB_PATTERN.test(dbName)) {
    throw new Error(
      `Refusing to run seed:dev against production-like host or database (${parsed.hostname}/${dbName}).`
    );
  }
}
