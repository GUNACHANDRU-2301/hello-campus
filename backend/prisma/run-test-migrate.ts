import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import dotenv from 'dotenv';

import { assertSafeTestDatabaseUrl } from '../src/config/dbGuard';

function main(): void {
  const cwd = process.cwd();
  const devEnvPath = path.join(cwd, '.env');
  const testEnvPath = path.join(cwd, '.env.test');

  const devParsed = fs.existsSync(devEnvPath) ? dotenv.parse(fs.readFileSync(devEnvPath)) : {};
  if (fs.existsSync(testEnvPath)) {
    dotenv.config({ path: testEnvPath, override: true });
  }

  const safeTestUrl = assertSafeTestDatabaseUrl(
    process.env.TEST_DATABASE_URL,
    process.env.DATABASE_URL ?? devParsed.DATABASE_URL
  );
  const directTestUrl = process.env.TEST_DIRECT_URL?.trim() || safeTestUrl;

  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: safeTestUrl,
      DIRECT_URL: directTestUrl,
    },
  });
}

main();
