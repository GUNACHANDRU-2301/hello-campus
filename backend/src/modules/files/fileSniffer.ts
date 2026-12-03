import path from 'node:path';

import { ValidationError } from '../../errors/AppError';

export interface SniffedFileResult {
  readonly detectedMimeType: string;
  readonly extension: string;
  readonly sanitizedOriginalName: string;
  readonly sizeBytes: number;
}

const BLOCKED_TEXT_SNIPPETS = ['<script', '<!doctype html', '<html', '<svg', '<?php', '#!'];

/** Strips path components, quotes, and control chars into a safe download filename. */
export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName.replace(/\0/g, '').trim());
  const cleaned = base
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/[^\x20-\x7E]/g, '_')
    .replace(/^\.+/, '')
    .trim();
  if (!cleaned) return 'file';
  return cleaned.slice(0, 120);
}

/** Formats byte size into human-readable MB / KB / B label. */
export function formatFileSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.round(bytes)} B`;
}

/** Maps a verified file extension to mobile Material card fileType. */
export function mapExtensionToMaterialFileType(ext: string): 'pdf' | 'slides' | 'doc' | 'sheet' {
  const lower = ext.toLowerCase();
  if (lower === 'pdf') return 'pdf';
  if (lower === 'pptx') return 'slides';
  if (lower === 'xlsx') return 'sheet';
  return 'doc';
}

function startsWithBytes(buf: Buffer, bytes: readonly number[], offset = 0): boolean {
  if (buf.length < offset + bytes.length) return false;
  return bytes.every((b, idx) => buf[offset + idx] === b);
}

function detectOpenXmlPackage(buf: Buffer): { mime: string; ext: string } | null {
  if (!startsWithBytes(buf, [0x50, 0x4b, 0x03, 0x04])) return null;
  const asciiScan = buf.toString('latin1', 0, Math.min(buf.length, 262_144));
  if (!asciiScan.includes('[Content_Types].xml')) return null;
  if (asciiScan.includes('word/')) {
    return {
      mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ext: 'docx',
    };
  }
  if (asciiScan.includes('xl/')) {
    return {
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ext: 'xlsx',
    };
  }
  if (asciiScan.includes('ppt/')) {
    return {
      mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      ext: 'pptx',
    };
  }
  return null;
}

function isSafeUtf8Text(buf: Buffer): boolean {
  if (buf.includes(0x00)) return false;
  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return false;
  }
  const sample = decoded.slice(0, 4096).toLowerCase();
  return !BLOCKED_TEXT_SNIPPETS.some((marker) => sample.includes(marker));
}

function normalizeClaimedExt(rawExt: string): string {
  const lower = rawExt.toLowerCase();
  if (lower === 'jpeg') return 'jpg';
  if (lower === 'csv' || lower === 'md') return 'txt';
  return lower;
}

function detectFormatFromMagicBytes(buf: Buffer): { mime: string; ext: string } {
  if (startsWithBytes(buf, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { mime: 'application/pdf', ext: 'pdf' };
  }
  if (startsWithBytes(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (startsWithBytes(buf, [0xff, 0xd8, 0xff])) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (
    startsWithBytes(buf, [0x52, 0x49, 0x46, 0x46]) &&
    startsWithBytes(buf, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  const ooxml = detectOpenXmlPackage(buf);
  if (ooxml) return ooxml;
  if (isSafeUtf8Text(buf)) {
    return { mime: 'text/plain', ext: 'txt' };
  }
  throw new ValidationError(
    'Unsupported or unsafe file type. Allowed formats: PDF, PNG, JPEG, WEBP, DOCX, XLSX, PPTX, TXT.'
  );
}

/** Inspects file magic bytes, enforces extension match and size/safety rules (never trusts client MIME). */
export function sniffAndValidateFile(
  buffer: Buffer,
  rawOriginalName: string,
  maxBytes: number
): SniffedFileResult {
  if (buffer.length === 0) {
    throw new ValidationError('Uploaded file cannot be empty');
  }
  if (buffer.length > maxBytes) {
    throw new ValidationError(`File exceeds maximum size limit (${formatFileSizeLabel(maxBytes)})`);
  }

  const sanitizedOriginalName = sanitizeFilename(rawOriginalName);
  const detected = detectFormatFromMagicBytes(buffer);
  const rawExt = path.extname(sanitizedOriginalName).slice(1);
  if (rawExt && normalizeClaimedExt(rawExt) !== detected.ext) {
    throw new ValidationError(
      `File magic bytes (${detected.ext}) do not match claimed .${rawExt.toLowerCase()} extension`
    );
  }

  return {
    detectedMimeType: detected.mime,
    extension: detected.ext,
    sanitizedOriginalName,
    sizeBytes: buffer.length,
  };
}
