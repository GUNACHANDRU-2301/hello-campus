import { ValidationError } from '../../errors/AppError';
import {
  MAX_ANNOUNCEMENT_ATTACHMENT_BYTES,
  MAX_ANNOUNCEMENT_ATTACHMENTS,
  validateAnnouncementAttachmentsBatch,
} from '../files/announcementAttachmentValidator';
import {
  MAX_ANNOUNCEMENT_IMAGE_BYTES,
  validateAnnouncementImagesBatch,
} from '../files/imageValidator';
import type { StorageProvider } from '../files/storage.interface';
import type { UploadedEventFileInput } from './events.types';

/** Validates and stores optional event poster + document/image attachments with orphan cleanup on error. */
export async function persistEventUploadedFiles(
  storage: StorageProvider,
  posterFile: { readonly buffer: Buffer; readonly originalname: string } | null | undefined,
  attachmentFiles: readonly { readonly buffer: Buffer; readonly originalname: string }[],
  existingAttachmentCount = 0
): Promise<{
  readonly poster: UploadedEventFileInput | null;
  readonly attachments: readonly UploadedEventFileInput[];
  readonly savedKeys: readonly string[];
}> {
  if (existingAttachmentCount + attachmentFiles.length > MAX_ANNOUNCEMENT_ATTACHMENTS) {
    throw new ValidationError(
      `Maximum ${MAX_ANNOUNCEMENT_ATTACHMENTS} attachments allowed per event`
    );
  }
  const posterMetas = posterFile
    ? validateAnnouncementImagesBatch([posterFile], MAX_ANNOUNCEMENT_IMAGE_BYTES)
    : [];
  const attachmentMetas = validateAnnouncementAttachmentsBatch(
    attachmentFiles,
    MAX_ANNOUNCEMENT_ATTACHMENT_BYTES
  );

  const savedKeys: string[] = [];
  try {
    let poster: UploadedEventFileInput | null = null;
    if (posterFile && posterMetas[0]) {
      const m = posterMetas[0];
      const handle = await storage.save(posterFile.buffer, m.extension);
      savedKeys.push(handle.storageKey);
      poster = {
        storageProvider: handle.storageProvider,
        storageKey: handle.storageKey,
        originalName: m.sanitizedOriginalName,
        detectedMimeType: m.detectedMimeType,
        extension: m.extension,
        sizeBytes: m.sizeBytes,
        sha256: handle.sha256,
      };
    }

    const attachments: UploadedEventFileInput[] = [];
    for (let i = 0; i < attachmentFiles.length; i += 1) {
      const meta = attachmentMetas[i]!;
      const handle = await storage.save(attachmentFiles[i]!.buffer, meta.extension);
      savedKeys.push(handle.storageKey);
      attachments.push({
        storageProvider: handle.storageProvider,
        storageKey: handle.storageKey,
        originalName: meta.sanitizedOriginalName,
        detectedMimeType: meta.detectedMimeType,
        extension: meta.extension,
        sizeBytes: meta.sizeBytes,
        sha256: handle.sha256,
      });
    }
    return { poster, attachments, savedKeys };
  } catch (err) {
    await Promise.all(savedKeys.map((key) => storage.delete(key).catch(() => undefined)));
    throw err;
  }
}
