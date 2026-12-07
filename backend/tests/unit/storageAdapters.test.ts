import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import { parseEnv } from '../../src/config/env';
import { createLocalDiskStorage } from '../../src/modules/files/localDiskStorage';
import { createR2Storage, type S3CommandExecutor } from '../../src/modules/files/r2Storage';
import { createConfiguredStorage } from '../../src/modules/files/storageFactory';

function streamToString(stream: NodeJS.ReadableStream): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on('data', (c: Buffer) => chunks.push(c));
    stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    stream.on('error', reject);
  });
}

describe('Storage Adapters (Local Disk & Mocked S3/R2)', () => {
  it('supports save, readStream, exists, delete, and key safety in LocalDiskStorage', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-local-adapter-'));
    try {
      const storage = createLocalDiskStorage(tmp);
      const saved = await storage.save(Buffer.from('%PDF-1.4\nlocal', 'utf8'), 'pdf');
      expect(saved.storageProvider).toBe('local');
      expect(await storage.exists(saved.storageKey)).toBe(true);
      await expect(streamToString(storage.readStream(saved.storageKey))).resolves.toContain(
        'local'
      );
      expect(() => storage.readStream('../bad.pdf')).toThrow(/Invalid storage key/);
      await storage.delete(saved.storageKey);
      expect(await storage.exists(saved.storageKey)).toBe(false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('supports save, readStream, exists, delete, and key safety in R2Storage using mocked S3 client', async () => {
    const bucketObjects = new Map<string, Buffer>();
    const sentCommands: unknown[] = [];

    const mockS3: S3CommandExecutor = {
      send(command: unknown) {
        sentCommands.push(command);
        if (command instanceof PutObjectCommand) {
          bucketObjects.set(command.input.Key!, Buffer.from(command.input.Body as Buffer));
          return Promise.resolve({});
        }
        if (command instanceof HeadObjectCommand) {
          if (!bucketObjects.has(command.input.Key!)) {
            return Promise.reject(Object.assign(new Error('Not Found'), { name: 'NotFound' }));
          }
          return Promise.resolve({});
        }
        if (command instanceof GetObjectCommand) {
          const data = bucketObjects.get(command.input.Key!);
          if (!data) {
            return Promise.reject(Object.assign(new Error('NoSuchKey'), { name: 'NoSuchKey' }));
          }
          return Promise.resolve({ Body: Readable.from([data]) });
        }
        if (command instanceof DeleteObjectCommand) {
          bucketObjects.delete(command.input.Key!);
          return Promise.resolve({});
        }
        return Promise.reject(new Error('Unexpected S3 command'));
      },
    };

    const r2 = createR2Storage(
      {
        bucket: 'unit-test-bucket',
        endpoint: 'https://example-account.r2.cloudflarestorage.com',
        accessKeyId: 'mock-access-key',
        secretAccessKey: 'mock-secret-key',
      },
      mockS3
    );

    const saved = await r2.save(Buffer.from('%PDF-1.7\nr2-payload', 'utf8'), 'pdf');
    expect(saved.storageProvider).toBe('r2');
    expect(saved.storageKey).toMatch(/\.pdf$/);
    expect(await r2.exists(saved.storageKey)).toBe(true);
    await expect(streamToString(r2.readStream(saved.storageKey))).resolves.toContain('r2-payload');
    expect(() => r2.readStream('../../secret.pdf')).toThrow(/Invalid storage key/);

    await r2.delete(saved.storageKey);
    expect(await r2.exists(saved.storageKey)).toBe(false);
    expect(sentCommands.some((c) => c instanceof PutObjectCommand)).toBe(true);
    expect(sentCommands.some((c) => c instanceof HeadObjectCommand)).toBe(true);
    expect(sentCommands.some((c) => c instanceof GetObjectCommand)).toBe(true);
    expect(sentCommands.some((c) => c instanceof DeleteObjectCommand)).toBe(true);
  });

  it('selects local vs r2 storage adapter cleanly via STORAGE_PROVIDER env', () => {
    const localEnv = parseEnv({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgresql://user:pw@localhost:5432/hello_campus_dev',
      JWT_ACCESS_SECRET: 'dev-access-secret-minimum-32-characters-long',
      JWT_REFRESH_SECRET: 'dev-refresh-secret-minimum-32-characters-long',
      STORAGE_PROVIDER: 'local',
    });
    expect(localEnv.storageProvider).toBe('local');
    expect(createConfiguredStorage(localEnv)).toBeDefined();

    const r2Env = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pw@db.example.com:5432/hello_campus_prod?sslmode=require',
      CORS_ORIGINS: 'https://admin.example.edu',
      JWT_ACCESS_SECRET: 'X9qL2mP8vR4tK7wN1zB5cH3jF6yD0sA!@#',
      JWT_REFRESH_SECRET: 'M4pT9xW2kR7nQ5vL8bC1hJ6dZ3fG0sE$%^',
      STORAGE_PROVIDER: 'r2',
      R2_BUCKET: 'pilot-private-files',
      R2_ENDPOINT: 'https://acct123.r2.cloudflarestorage.com',
      R2_ACCESS_KEY_ID: 'fake-r2-access-key-id',
      R2_SECRET_ACCESS_KEY: 'fake-r2-secret-access-key',
    });
    expect(r2Env.storageProvider).toBe('r2');
    expect(createConfiguredStorage(r2Env)).toBeDefined();
  });
});
