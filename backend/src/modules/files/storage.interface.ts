export interface StoredObjectHandle {
  readonly storageProvider: 'local';
  readonly storageKey: string;
  readonly sizeBytes: number;
  readonly sha256: string;
}

/** Storage abstraction decoupling domain persistence from physical storage backend (local disk / S3). */
export interface StorageProvider {
  save(buffer: Buffer, extension: string): Promise<StoredObjectHandle>;
  readStream(storageKey: string): NodeJS.ReadableStream;
  exists(storageKey: string): Promise<boolean>;
  delete(storageKey: string): Promise<void>;
}
