import type { AppEnv } from '../../config/env';
import { createLocalDiskStorage } from './localDiskStorage';
import { createR2Storage } from './r2Storage';
import type { StorageProvider } from './storage.interface';

/** Selects configured storage adapter (`local` for dev, `r2` for S3-compatible pilot/prod). */
export function createConfiguredStorage(
  env: Pick<AppEnv, 'storageProvider' | 'uploadDir' | 'r2'>
): StorageProvider {
  if (env.storageProvider === 'r2') {
    if (!env.r2) {
      throw new Error('R2 storage configuration is missing');
    }
    return createR2Storage(env.r2);
  }
  return createLocalDiskStorage(env.uploadDir);
}
