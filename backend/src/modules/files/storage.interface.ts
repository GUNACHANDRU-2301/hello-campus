import { ForbiddenError } from '../../errors/AppError';

export const SAFE_STORAGE_KEY_REGEX = /^[a-z0-9-]+\.[a-z0-9]+$/i;

/** Validates flat UUID.ext storage keys consistently across all storage providers. */
export function assertSafeStorageKey(storageKey: string): void {
  if (!SAFE_STORAGE_KEY_REGEX.test(storageKey)) {
    throw new ForbiddenError('Invalid storage key');
  }
}

export interface StoredObjectHandle {
  readonly storageProvider: 'local' | 'r2';
  readonly storageKey: string;
  readonly sizeBytes: number;
  readonly sha256: string;
}

/** Storage abstraction decoupling domain persistence from physical storage backend (local disk / R2). */
export interface StorageProvider {
  save(buffer: Buffer, extension: string): Promise<StoredObjectHandle>;
  readStream(storageKey: string): NodeJS.ReadableStream;
  exists(storageKey: string): Promise<boolean>;
  delete(storageKey: string): Promise<void>;
}
