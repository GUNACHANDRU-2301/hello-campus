import path from 'node:path';

import { AppError, ValidationError } from '../../errors/AppError';
import { formatFileSizeLabel, sanitizeFilename } from './fileSniffer';

export const MAX_ANNOUNCEMENT_IMAGES = 3;
export const MAX_ANNOUNCEMENT_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION_PX = 8000;
export const MAX_IMAGE_PIXELS = 25_000_000;

export interface ValidatedImageResult {
  readonly detectedMimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  readonly extension: 'jpg' | 'png' | 'webp';
  readonly sanitizedOriginalName: string;
  readonly sizeBytes: number;
  readonly width: number;
  readonly height: number;
}

function startsWith(buf: Buffer, bytes: readonly number[], offset = 0): boolean {
  if (buf.length < offset + bytes.length) return false;
  return bytes.every((b, i) => buf[offset + i] === b);
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } {
  if (buf.length < 24 || buf.toString('ascii', 12, 16) !== 'IHDR') {
    throw new ValidationError('Malformed PNG header');
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } {
  if (buf.length < 30) throw new ValidationError('Malformed WebP image');
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8 ') {
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) {
      throw new ValidationError('Malformed VP8 WebP frame header');
    }
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L') {
    if (buf[20] !== 0x2f) throw new ValidationError('Malformed lossless WebP header');
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8X') {
    const width = 1 + buf.readUIntLE(24, 3);
    const height = 1 + buf.readUIntLE(27, 3);
    return { width, height };
  }
  throw new ValidationError('Unsupported WebP chunk layout');
}

function isJpegSofMarker(marker: number): boolean {
  return (
    (marker >= 0xc0 && marker <= 0xc3) ||
    (marker >= 0xc5 && marker <= 0xc7) ||
    (marker >= 0xc9 && marker <= 0xcb) ||
    (marker >= 0xcd && marker <= 0xcf)
  );
}

function parseJpegDimensions(buf: Buffer): { width: number; height: number } {
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) {
      throw new ValidationError('Malformed JPEG marker stream');
    }
    while (offset < buf.length && buf[offset] === 0xff) offset += 1;
    if (offset >= buf.length) break;
    const marker = buf[offset]!;
    offset += 1;
    if (
      marker === 0xd8 ||
      marker === 0xd9 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd7)
    ) {
      continue;
    }
    if (marker === 0xda) break;
    if (offset + 2 > buf.length) break;
    const segmentLen = buf.readUInt16BE(offset);
    if (segmentLen < 2 || offset + segmentLen > buf.length) {
      throw new ValidationError('Invalid JPEG segment length');
    }
    if (isJpegSofMarker(marker)) {
      if (offset + 7 > buf.length) throw new ValidationError('Truncated JPEG SOF header');
      return {
        height: buf.readUInt16BE(offset + 3),
        width: buf.readUInt16BE(offset + 5),
      };
    }
    offset += segmentLen;
  }
  throw new ValidationError('Missing JPEG frame dimensions');
}

function detectImageFormat(buf: Buffer): {
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  ext: 'jpg' | 'png' | 'webp';
  dimensions: { width: number; height: number };
} {
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { mime: 'image/png', ext: 'png', dimensions: parsePngDimensions(buf) };
  }
  if (startsWith(buf, [0xff, 0xd8, 0xff])) {
    return { mime: 'image/jpeg', ext: 'jpg', dimensions: parseJpegDimensions(buf) };
  }
  if (startsWith(buf, [0x52, 0x49, 0x46, 0x46]) && startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8)) {
    return { mime: 'image/webp', ext: 'webp', dimensions: parseWebpDimensions(buf) };
  }
  throw new ValidationError('Unsupported image format. Only JPG, PNG, and WebP images are allowed');
}

/** Validates an announcement image buffer by magic bytes, extension match, size, and safe dimensions. */
export function validateAnnouncementImageBuffer(
  buffer: Buffer,
  rawOriginalName: string,
  maxBytes: number = MAX_ANNOUNCEMENT_IMAGE_BYTES
): ValidatedImageResult {
  if (buffer.length === 0) {
    throw new ValidationError('Uploaded image cannot be empty');
  }
  if (buffer.length > maxBytes) {
    throw new AppError(
      413,
      'VALIDATION_ERROR',
      `Image exceeds maximum size limit (${formatFileSizeLabel(maxBytes)})`
    );
  }

  const sanitizedOriginalName = sanitizeFilename(rawOriginalName);
  const detected = detectImageFormat(buffer);
  const rawExt = path.extname(sanitizedOriginalName).slice(1).toLowerCase();
  const normalizedExt = rawExt === 'jpeg' ? 'jpg' : rawExt;
  if (normalizedExt && normalizedExt !== detected.ext) {
    throw new ValidationError(
      `Image magic bytes (${detected.ext}) do not match claimed .${rawExt} extension`
    );
  }

  const { width, height } = detected.dimensions;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_IMAGE_DIMENSION_PX ||
    height > MAX_IMAGE_DIMENSION_PX ||
    width * height > MAX_IMAGE_PIXELS
  ) {
    throw new ValidationError('Image dimensions are invalid or exceed allowed bounds');
  }

  return {
    detectedMimeType: detected.mime,
    extension: detected.ext,
    sanitizedOriginalName,
    sizeBytes: buffer.length,
    width,
    height,
  };
}

/** Enforces maximum 3-image cap and validates every image buffer in an announcement upload batch. */
export function validateAnnouncementImagesBatch(
  files: readonly { readonly buffer: Buffer; readonly originalname: string }[],
  maxBytes: number = MAX_ANNOUNCEMENT_IMAGE_BYTES
): readonly ValidatedImageResult[] {
  if (files.length > MAX_ANNOUNCEMENT_IMAGES) {
    throw new ValidationError(
      `At most ${MAX_ANNOUNCEMENT_IMAGES} images may be attached per announcement`
    );
  }
  return files.map((file) =>
    validateAnnouncementImageBuffer(file.buffer, file.originalname, maxBytes)
  );
}
