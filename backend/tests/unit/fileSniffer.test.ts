import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  formatFileSizeLabel,
  mapExtensionToMaterialFileType,
  sanitizeFilename,
  sniffAndValidateFile,
} from '../../src/modules/files/fileSniffer';
import { createLocalDiskStorage } from '../../src/modules/files/localDiskStorage';

describe('File Sniffing, Sanitization & LocalDiskStorage', () => {
  it('sniffs real PDF and PNG headers and rejects magic-byte extension mismatches', () => {
    const pdf = sniffAndValidateFile(
      Buffer.from('%PDF-1.7\n1 0 obj <<>> endobj\n', 'utf-8'),
      '../../notes?.pdf',
      1024 * 1024
    );
    expect(pdf.detectedMimeType).toBe('application/pdf');
    expect(pdf.extension).toBe('pdf');
    expect(pdf.sanitizedOriginalName).toBe('notes_.pdf');

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const png = sniffAndValidateFile(pngHeader, 'diagram.png', 1024 * 1024);
    expect(png.detectedMimeType).toBe('image/png');
    expect(png.extension).toBe('png');

    expect(() => sniffAndValidateFile(pngHeader, 'spoofed.pdf', 1024 * 1024)).toThrow(
      /do not match claimed/i
    );
    expect(() => sniffAndValidateFile(pngHeader, 'diagram.exe', 1024 * 1024)).toThrow(
      /do not match claimed/i
    );
  });

  it('rejects empty files, oversized payloads, executable headers, and HTML/SVG scripts', () => {
    expect(() => sniffAndValidateFile(Buffer.alloc(0), 'empty.pdf', 1024)).toThrow(/empty/i);
    expect(() => sniffAndValidateFile(Buffer.from('%PDF-1.4\n'), 'big.pdf', 4)).toThrow(
      /maximum size limit/i
    );
    expect(() =>
      sniffAndValidateFile(Buffer.from([0x4d, 0x5a, 0x90, 0x00]), 'fake.pdf', 1024)
    ).toThrow(/Unsupported or unsafe/i);
    expect(() =>
      sniffAndValidateFile(Buffer.from('<script>alert(1)</script>', 'utf-8'), 'note.txt', 1024)
    ).toThrow(/Unsupported or unsafe/i);
    expect(() =>
      sniffAndValidateFile(Buffer.from('<svg onload="x()"></svg>', 'utf-8'), 'icon.txt', 1024)
    ).toThrow(/Unsupported or unsafe/i);
  });

  it('sanitizes filenames and maps extensions cleanly', () => {
    expect(sanitizeFilename('..\\..\\secret\0"file".pdf')).toBe('secret_file_.pdf');
    expect(formatFileSizeLabel(2 * 1024 * 1024)).toBe('2.0 MB');
    expect(mapExtensionToMaterialFileType('pptx')).toBe('slides');
    expect(mapExtensionToMaterialFileType('xlsx')).toBe('sheet');
  });

  it('saves, reads, and blocks traversal paths in localDiskStorage', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-storage-unit-'));
    try {
      const storage = createLocalDiskStorage(tmp);
      const saved = await storage.save(Buffer.from('%PDF-1.4\nhello', 'utf-8'), 'pdf');
      expect(await storage.exists(saved.storageKey)).toBe(true);
      await expect(storage.exists('../escape.pdf')).rejects.toThrow(/Invalid storage key/);
      await storage.delete(saved.storageKey);
      expect(await storage.exists(saved.storageKey)).toBe(false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
