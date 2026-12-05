import { AppError, ValidationError } from '../../src/errors/AppError';
import {
  MAX_ANNOUNCEMENT_IMAGE_BYTES,
  validateAnnouncementImageBuffer,
  validateAnnouncementImagesBatch,
} from '../../src/modules/files/imageValidator';

function makePng(width: number, height: number): Buffer {
  const buf = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  buf[24] = 8;
  buf[25] = 6;
  return buf;
}

function makeJpeg(width: number, height: number): Buffer {
  return Buffer.from([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x0b,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x01,
    0x01,
    0x11,
    0x00,
    0xff,
    0xd9,
  ]);
}

function makeVp8Webp(width: number, height: number): Buffer {
  const buf = Buffer.alloc(32);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(24, 4);
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8 ', 12, 'ascii');
  buf.writeUInt32LE(12, 16);
  buf[23] = 0x9d;
  buf[24] = 0x01;
  buf[25] = 0x2a;
  buf.writeUInt16LE(width & 0x3fff, 26);
  buf.writeUInt16LE(height & 0x3fff, 28);
  return buf;
}

function makeVp8lWebp(width: number, height: number): Buffer {
  const buf = Buffer.alloc(30);
  buf.write('RIFF', 0, 'ascii');
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8L', 12, 'ascii');
  buf[20] = 0x2f;
  const packed = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14);
  buf.writeUInt32LE(packed >>> 0, 21);
  return buf;
}

describe('Announcement Image Validator (Batch 2)', () => {
  it('accepts valid PNG, JPEG, and WebP images and extracts real pixel dimensions', () => {
    const png = validateAnnouncementImageBuffer(makePng(320, 180), 'banner.png');
    expect(png).toEqual({
      detectedMimeType: 'image/png',
      extension: 'png',
      sanitizedOriginalName: 'banner.png',
      sizeBytes: 33,
      width: 320,
      height: 180,
    });

    const jpg = validateAnnouncementImageBuffer(makeJpeg(640, 480), 'poster.jpeg');
    expect(jpg.detectedMimeType).toBe('image/jpeg');
    expect(jpg.extension).toBe('jpg');
    expect(jpg.width).toBe(640);
    expect(jpg.height).toBe(480);

    const webp = validateAnnouncementImageBuffer(makeVp8Webp(400, 200), 'card.webp');
    expect(webp.detectedMimeType).toBe('image/webp');
    expect(webp.width).toBe(400);
    expect(webp.height).toBe(200);

    const webpLossless = validateAnnouncementImageBuffer(makeVp8lWebp(120, 90), 'lossless.webp');
    expect(webpLossless.width).toBe(120);
    expect(webpLossless.height).toBe(90);
  });

  it('rejects SVG, HTML, PDF, DOCX, corrupt payloads, and spoofed extensions', () => {
    expect(() =>
      validateAnnouncementImageBuffer(Buffer.from('<svg xmlns="x"></svg>'), 'evil.svg')
    ).toThrow(ValidationError);
    expect(() =>
      validateAnnouncementImageBuffer(Buffer.from('<!doctype html><script>1</script>'), 'p.png')
    ).toThrow(ValidationError);
    expect(() => validateAnnouncementImageBuffer(Buffer.from('%PDF-1.7\nbody'), 'doc.jpg')).toThrow(
      ValidationError
    );

    const docx = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from('[Content_Types].xml word/document.xml'),
    ]);
    expect(() => validateAnnouncementImageBuffer(docx, 'fake.webp')).toThrow(ValidationError);
    expect(() => validateAnnouncementImageBuffer(makePng(10, 10), 'spoofed.jpg')).toThrow(
      ValidationError
    );
    expect(() => validateAnnouncementImageBuffer(Buffer.alloc(0), 'empty.png')).toThrow(
      ValidationError
    );
    expect(() => validateAnnouncementImageBuffer(Buffer.from('random-bytes'), 'bad.png')).toThrow(
      ValidationError
    );
  });

  it('rejects oversized >5MB images, >3 images batch count, and unreasonable dimensions', () => {
    const oversized = Buffer.alloc(MAX_ANNOUNCEMENT_IMAGE_BYTES + 1);
    makePng(100, 100).copy(oversized, 0);
    let thrown: unknown;
    try {
      validateAnnouncementImageBuffer(oversized, 'huge.png');
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(AppError);
    expect((thrown as AppError).statusCode).toBe(413);

    expect(() =>
      validateAnnouncementImagesBatch([
        { buffer: makePng(10, 10), originalname: '1.png' },
        { buffer: makePng(10, 10), originalname: '2.png' },
        { buffer: makePng(10, 10), originalname: '3.png' },
        { buffer: makePng(10, 10), originalname: '4.png' },
      ])
    ).toThrow(/At most 3 images/);

    expect(() => validateAnnouncementImageBuffer(makePng(0, 100), 'zero.png')).toThrow(
      ValidationError
    );
    expect(() => validateAnnouncementImageBuffer(makePng(9000, 100), 'too-wide.png')).toThrow(
      ValidationError
    );
    expect(() => validateAnnouncementImageBuffer(makePng(6000, 6000), 'huge-px.png')).toThrow(
      ValidationError
    );
  });
});
