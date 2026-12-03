import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { ForbiddenError } from '../../errors/AppError';
import type { StorageProvider, StoredObjectHandle } from './storage.interface';

const SAFE_STORAGE_KEY_REGEX = /^[a-z0-9-]+\.[a-z0-9]+$/i;

/** Local filesystem implementation of `StorageProvider` with strict path-traversal guards. */
export function createLocalDiskStorage(rootDir: string): StorageProvider {
  const resolvedRoot = path.resolve(rootDir);

  function resolveSafePath(storageKey: string): string {
    if (!SAFE_STORAGE_KEY_REGEX.test(storageKey)) {
      throw new ForbiddenError('Invalid storage key');
    }
    const target = path.resolve(resolvedRoot, storageKey);
    if (!target.startsWith(`${resolvedRoot}${path.sep}`)) {
      throw new ForbiddenError('Storage path traversal blocked');
    }
    return target;
  }

  return {
    async save(buffer: Buffer, extension: string): Promise<StoredObjectHandle> {
      const cleanExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
      const storageKey = `${randomUUID()}.${cleanExt}`;
      const targetPath = resolveSafePath(storageKey);

      await fs.promises.mkdir(resolvedRoot, { recursive: true });
      await fs.promises.writeFile(targetPath, buffer);

      const sha256 = createHash('sha256').update(buffer).digest('hex');
      return {
        storageProvider: 'local',
        storageKey,
        sizeBytes: buffer.length,
        sha256,
      };
    },

    readStream(storageKey: string): NodeJS.ReadableStream {
      const targetPath = resolveSafePath(storageKey);
      return fs.createReadStream(targetPath);
    },

    async exists(storageKey: string): Promise<boolean> {
      const targetPath = resolveSafePath(storageKey);
      try {
        await fs.promises.access(targetPath, fs.constants.R_OK);
        return true;
      } catch {
        return false;
      }
    },

    async delete(storageKey: string): Promise<void> {
      const targetPath = resolveSafePath(storageKey);
      try {
        await fs.promises.unlink(targetPath);
      } catch {
        // Ignore already-removed files during cleanup.
      }
    },
  };
}
