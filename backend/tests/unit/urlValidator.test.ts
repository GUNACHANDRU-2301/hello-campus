import { ValidationError } from '../../src/errors/AppError';
import { validateHttpsRegistrationUrl } from '../../src/modules/announcements/urlValidator';

describe('Announcement HTTPS URL Validator (Batch 2)', () => {
  it('accepts valid https:// registration URLs cleanly', () => {
    expect(validateHttpsRegistrationUrl(' https://events.campus.edu/register?id=42 ')).toBe(
      'https://events.campus.edu/register?id=42'
    );
  });

  it('rejects http, javascript, data, file, embedded credentials, blanks, and oversized URLs', () => {
    const blocked = [
      '',
      '   ',
      'http://events.campus.edu/register',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'https://user:secret@events.campus.edu/register',
      'https://events.campus.edu/with space',
      'not-a-url',
      `https://events.campus.edu/${'a'.repeat(500)}`,
    ];

    for (const candidate of blocked) {
      expect(() => validateHttpsRegistrationUrl(candidate)).toThrow(ValidationError);
    }
  });
});
