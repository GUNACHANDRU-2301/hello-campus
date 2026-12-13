import { AppError, ValidationError } from '../../src/errors/AppError';
import {
  MAX_ANNOUNCEMENT_ATTACHMENT_BYTES,
  validateAnnouncementAttachmentsBatch,
} from '../../src/modules/files/announcementAttachmentValidator';

function makePdf(): Buffer {
  return Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
}

function makeZipOpenXml(entryPath: string): Buffer {
  return Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from(`[Content_Types].xml/${entryPath}document.xml`, 'ascii'),
  ]);
}

function makePng(): Buffer {
  const buf = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  return buf;
}

function makeJpeg(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
}

describe('Announcement Attachment Validator', () => {
  it('accepts pdf, docx, xlsx, pptx, jpg/jpeg, and png and sanitizes filenames', () => {
    const validated = validateAnnouncementAttachmentsBatch([
      { buffer: makePdf(), originalname: '../../Syllabus 2026?.pdf' },
      { buffer: makeZipOpenXml('word/'), originalname: 'notes.docx' },
      { buffer: makeZipOpenXml('xl/'), originalname: 'marks.xlsx' },
      { buffer: makeZipOpenXml('ppt/'), originalname: 'slides.pptx' },
      { buffer: makeJpeg(), originalname: 'photo.jpeg' },
    ]);

    expect(validated).toHaveLength(5);
    expect(validated[0]).toMatchObject({
      extension: 'pdf',
      detectedMimeType: 'application/pdf',
      sanitizedOriginalName: 'Syllabus 2026_.pdf',
    });
    expect(validated[1]?.extension).toBe('docx');
    expect(validated[2]?.extension).toBe('xlsx');
    expect(validated[3]?.extension).toBe('pptx');
    expect(validated[4]?.extension).toBe('jpg');

    const pngOnly = validateAnnouncementAttachmentsBatch([
      { buffer: makePng(), originalname: 'flyer.png' },
    ]);
    expect(pngOnly[0]?.extension).toBe('png');
  });

  it('rejects unsupported types (txt, webp), spoofed headers, >10 MB, and >5 files', () => {
    expect(() =>
      validateAnnouncementAttachmentsBatch([
        { buffer: Buffer.from('plain text schedule'), originalname: 'readme.txt' },
      ])
    ).toThrow(ValidationError);

    expect(() =>
      validateAnnouncementAttachmentsBatch([
        { buffer: makePdf(), originalname: 'fake.jpg' },
      ])
    ).toThrow(ValidationError);

    expect(() =>
      validateAnnouncementAttachmentsBatch([
        { buffer: Buffer.from('<script>alert(1)</script>'), originalname: 'evil.pdf' },
      ])
    ).toThrow(ValidationError);

    const over10Mb = Buffer.alloc(MAX_ANNOUNCEMENT_ATTACHMENT_BYTES + 1);
    Buffer.from('%PDF-1.7\n').copy(over10Mb, 0);
    expect(() =>
      validateAnnouncementAttachmentsBatch([{ buffer: over10Mb, originalname: 'huge.pdf' }])
    ).toThrow(AppError);

    expect(() =>
      validateAnnouncementAttachmentsBatch([
        { buffer: makePdf(), originalname: '1.pdf' },
        { buffer: makePdf(), originalname: '2.pdf' },
        { buffer: makePdf(), originalname: '3.pdf' },
        { buffer: makePdf(), originalname: '4.pdf' },
        { buffer: makePdf(), originalname: '5.pdf' },
        { buffer: makePdf(), originalname: '6.pdf' },
      ])
    ).toThrow(ValidationError);
  });
});
