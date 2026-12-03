import {
  isDeadlinePassed,
  isSafeHttpsUrl,
  parseSafeHttpsUrl,
  validateOptionalHttpsUrl,
} from '../utils/urlValidator';

describe('urlValidator (strict https-only)', () => {
  it('allows valid https URLs and extracts hostname cleanly', () => {
    expect(parseSafeHttpsUrl('https://events.campus.edu/register?id=42')).toEqual({
      href: 'https://events.campus.edu/register?id=42',
      hostname: 'events.campus.edu',
    });
    expect(parseSafeHttpsUrl('  https://forms.example.org/rsvp  ')).toEqual({
      href: 'https://forms.example.org/rsvp',
      hostname: 'forms.example.org',
    });
    expect(isSafeHttpsUrl('https://portal.edu:8443/path')).toBe(true);
    expect(validateOptionalHttpsUrl('')).toBeNull();
    expect(validateOptionalHttpsUrl('https://events.campus.edu/form')).toBeNull();
  });

  it('blocks http, javascript, file, data, credentials, whitespace, and malformed URLs', () => {
    const blockedCases = [
      'http://events.campus.edu/register',
      'HTTP://events.campus.edu',
      'javascript:alert(1)',
      'JAVASCRIPT:void(0)',
      'file:///etc/passwd',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'mailto:admin@campus.edu',
      'tel:+15551234567',
      'ftp://files.campus.edu/file.pdf',
      'https://user:pass@events.campus.edu',
      'https://events campus.edu',
      'not-a-url',
      'https://',
      '',
      '   ',
    ];

    for (const candidate of blockedCases) {
      expect(parseSafeHttpsUrl(candidate)).toBeNull();
      expect(isSafeHttpsUrl(candidate)).toBe(false);
    }

    expect(validateOptionalHttpsUrl('http://insecure.edu')).toContain('https://');
    expect(validateOptionalHttpsUrl('javascript:alert(1)')).toContain('https://');
    expect(validateOptionalHttpsUrl('data:text/plain,hi')).toContain('https://');
    expect(validateOptionalHttpsUrl('file:///tmp/a.html')).toContain('https://');
  });

  it('evaluates registration deadline expiry cleanly', () => {
    const now = new Date('2026-12-01T12:00:00Z');
    expect(isDeadlinePassed(undefined, now)).toBe(false);
    expect(isDeadlinePassed('invalid-date', now)).toBe(false);
    expect(isDeadlinePassed('2026-12-02T12:00:00Z', now)).toBe(false);
    expect(isDeadlinePassed('2026-12-01T11:59:59Z', now)).toBe(true);
    expect(isDeadlinePassed('2026-12-01T12:00:00Z', now)).toBe(true);
  });
});
