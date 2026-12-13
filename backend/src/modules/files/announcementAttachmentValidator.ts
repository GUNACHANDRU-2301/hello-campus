import { AppError, ValidationError } from '../../errors/AppError';
import { sniffAndValidateFile } from './fileSniffer';

export const MAX_ANNOUNCEMENT_ATTACHMENTS = 5;
export const MAX_ANNOUNCEMENT_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const ALLOWED_ATTACHMENT_EXTENSIONS = new Set([
  'pdf',
  'docx',
  'xlsx',
  'pptx',
  'jpg',
  'png',
]);

export interface ValidatedAnnouncementAttachment {
  readonly detectedMimeType: string;
  readonly extension: string;
  readonly sanitizedOriginalName: string;
  readonly sizeBytes: number;
}

/**
 * Validates up to 5 announcement document/image attachments (<= 10 MB each)
 * via magic-byte sniffing and strict allowlist enforcement.
 */
export function validateAnnouncementAttachmentsBatch(
  files: readonly { readonly buffer: Buffer; readonly originalname: string }[],
  maxBytes = MAX_ANNOUNCEMENT_ATTACHMENT_BYTES
): ValidatedAnnouncementAttachment[] {
  if (files.length > MAX_ANNOUNCEMENT_ATTACHMENTS) {
    throw new ValidationError(
      `Maximum ${MAX_ANNOUNCEMENT_ATTACHMENTS} attachments allowed per announcement`
    );
  }

  return files.map((file) => {
    if (file.buffer.length > maxBytes) {
      throw new AppError(413, 'VALIDATION_ERROR', 'Uploaded file exceeds maximum size limit');
    }
    const sniffed = sniffAndValidateFile(file.buffer, file.originalname, maxBytes);
    if (!ALLOWED_ATTACHMENT_EXTENSIONS.has(sniffed.extension)) {
      throw new ValidationError(
        'Unsupported attachment type. Allowed formats: PDF, DOCX, XLSX, PPTX, JPG, PNG.'
      );
    }
    return sniffed;
  });
}
