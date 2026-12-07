import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createHash, randomUUID } from 'node:crypto';
import { PassThrough, Readable } from 'node:stream';

import {
  assertSafeStorageKey,
  type StorageProvider,
  type StoredObjectHandle,
} from './storage.interface';

export interface R2StorageConfig {
  readonly bucket: string;
  readonly endpoint: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly region?: string;
}

export interface S3CommandExecutor {
  send(command: unknown): Promise<unknown>;
}

interface S3GetObjectResult {
  readonly Body?:
    | (NodeJS.ReadableStream & { pipe?: unknown })
    | { readonly transformToWebStream?: () => unknown }
    | AsyncIterable<Uint8Array>;
}

function isMissingObjectError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {
    readonly name?: string;
    readonly $metadata?: { readonly httpStatusCode?: number };
  };
  return e.name === 'NotFound' || e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404;
}

function bodyToReadable(body: NonNullable<S3GetObjectResult['Body']>): NodeJS.ReadableStream {
  if (typeof (body as { pipe?: unknown }).pipe === 'function') {
    return body as NodeJS.ReadableStream;
  }
  const maybeWeb = body as { transformToWebStream?: () => unknown };
  if (typeof maybeWeb.transformToWebStream === 'function') {
    return Readable.fromWeb(
      maybeWeb.transformToWebStream() as Parameters<typeof Readable.fromWeb>[0]
    );
  }
  return Readable.from(body as AsyncIterable<Uint8Array>);
}

/** Cloudflare R2 / S3-compatible implementation of `StorageProvider`. Never exposes public URLs. */
export function createR2Storage(
  config: R2StorageConfig,
  injectedClient?: S3CommandExecutor
): StorageProvider {
  const client: S3CommandExecutor =
    injectedClient ??
    new S3Client({
      region: config.region ?? 'auto',
      endpoint: config.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

  return {
    async save(buffer: Buffer, extension: string): Promise<StoredObjectHandle> {
      const cleanExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
      const storageKey = `${randomUUID()}.${cleanExt}`;
      assertSafeStorageKey(storageKey);

      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: storageKey,
          Body: buffer,
          ContentLength: buffer.length,
        })
      );

      const sha256 = createHash('sha256').update(buffer).digest('hex');
      return {
        storageProvider: 'r2',
        storageKey,
        sizeBytes: buffer.length,
        sha256,
      };
    },

    readStream(storageKey: string): NodeJS.ReadableStream {
      assertSafeStorageKey(storageKey);
      const pass = new PassThrough();

      client
        .send(new GetObjectCommand({ Bucket: config.bucket, Key: storageKey }))
        .then((res) => {
          const result = res as S3GetObjectResult;
          if (!result.Body) {
            pass.destroy(new Error('Stored object body is empty'));
            return;
          }
          const src = bodyToReadable(result.Body);
          src.on('error', (err: unknown) => {
            pass.destroy(err instanceof Error ? err : new Error(String(err)));
          });
          src.pipe(pass);
        })
        .catch((err: unknown) => {
          pass.destroy(err instanceof Error ? err : new Error(String(err)));
        });

      return pass;
    },

    async exists(storageKey: string): Promise<boolean> {
      assertSafeStorageKey(storageKey);
      try {
        await client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: storageKey }));
        return true;
      } catch (err) {
        if (isMissingObjectError(err)) return false;
        throw err;
      }
    },

    async delete(storageKey: string): Promise<void> {
      assertSafeStorageKey(storageKey);
      try {
        await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: storageKey }));
      } catch (err) {
        if (!isMissingObjectError(err)) throw err;
      }
    },
  };
}
