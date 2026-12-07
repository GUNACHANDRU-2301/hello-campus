import { GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import request from 'supertest';

import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import { createR2Storage, type S3CommandExecutor } from '../../src/modules/files/r2Storage';
import { buildB5FileDownloadStubs, buildTinyPngBuffer } from './b5.files.stubs';
import { TEST_ENV } from './testFixtures';

function bearer(userId: string, roles: string[]) {
  return `Bearer ${signAccessToken({ userId, tokenVersion: 0, roles }, TEST_ENV)}`;
}

describe('Authorized Download Guardrails with Mocked R2 Storage Provider', () => {
  it('enforces identical audience authorization and private download headers when backed by R2', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-r2-int-'));
    try {
      const s = await buildB5FileDownloadStubs(tmpDir);
      const classImg = await s.filesRepo.findFileAccessContext(s.ids.imgClassAId);
      const pngBytes = buildTinyPngBuffer();
      const bucket = new Map<string, Buffer>([[classImg!.storageKey, pngBytes]]);
      let s3Gets = 0;

      const mockS3: S3CommandExecutor = {
        send(command: unknown) {
          if (command instanceof HeadObjectCommand) {
            return bucket.has(command.input.Key!)
              ? Promise.resolve({})
              : Promise.reject(Object.assign(new Error('NotFound'), { name: 'NotFound' }));
          }
          if (command instanceof GetObjectCommand) {
            s3Gets += 1;
            const bytes = bucket.get(command.input.Key!);
            return bytes
              ? Promise.resolve({ Body: Readable.from([bytes]) })
              : Promise.reject(Object.assign(new Error('NoSuchKey'), { name: 'NoSuchKey' }));
          }
          return Promise.resolve({});
        },
      };

      const r2 = createR2Storage(
        {
          bucket: 'pilot-bucket',
          endpoint: 'https://mock-acct.r2.cloudflarestorage.com',
          accessKeyId: 'mock-id',
          secretAccessKey: 'mock-secret',
        },
        mockS3
      );

      const app = createApp({
        env: TEST_ENV,
        authRepo: s.authRepo,
        filesRepo: s.filesRepo,
        storageProvider: r2,
      });

      // Unauthorized student from another class gets 403 BEFORE touching S3 GetObject
      await request(app)
        .get(`/api/v1/files/${s.ids.imgClassAId}/download`)
        .set('Authorization', bearer(s.ids.stu2User, ['STUDENT']))
        .expect(403);
      expect(s3Gets).toBe(0);

      // Soft-deleted announcement image still blocked (404)
      await request(app)
        .get(`/api/v1/files/${s.ids.imgDeletedId}/download`)
        .set('Authorization', bearer(s.ids.stu1User, ['STUDENT']))
        .expect(404);
      expect(s3Gets).toBe(0);

      // Authorized student receives private streamed bytes + strict headers
      const okRes = await request(app)
        .get(`/api/v1/files/${s.ids.imgClassAId}/download`)
        .set('Authorization', bearer(s.ids.stu1User, ['STUDENT']))
        .expect(200);
      expect(s3Gets).toBe(1);
      expect(okRes.headers['x-content-type-options']).toBe('nosniff');
      expect(okRes.headers['cache-control']).toBe('private, no-store');
      expect(okRes.headers['content-disposition']).toMatch(/^attachment;/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
