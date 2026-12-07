import { ValidationError } from '../../src/errors/AppError';
import {
  assertNewPasswordAllowed,
  formatDobDdmmyyyy,
  normalizeLoginIdentifier,
  parseIsoDateOnly,
  validatePasswordStrength,
} from '../../src/modules/auth/auth.policy';

describe('Auth Policy, DOB Password & Identifier Helpers (Unit)', () => {
  it('parses valid YYYY-MM-DD dates strictly and derives DDMMYYYY format', () => {
    const dob = parseIsoDateOnly('2004-05-09');
    expect(dob).not.toBeNull();
    expect(formatDobDdmmyyyy(dob!)).toBe('09052004');
    expect(parseIsoDateOnly('2024-02-30')).toBeNull();
    expect(parseIsoDateOnly('09-05-2004')).toBeNull();
  });

  it('resolves login identifiers by checking @ in auth service helper only', () => {
    expect(normalizeLoginIdentifier({ identifier: '  Student1.Demo@Campus.EDU ' })).toEqual({
      normalized: 'student1.demo@campus.edu',
      isEmail: true,
    });
    expect(normalizeLoginIdentifier({ identifier: '  demo2601  ' })).toEqual({
      normalized: 'demo2601',
      isEmail: false,
    });
    expect(normalizeLoginIdentifier({ identifier: 'FAC-DEMO-01' })).toEqual({
      normalized: 'fac-demo-01',
      isEmail: false,
    });
  });

  it('rejects weak passwords, same password, and student DOB patterns on change-password', () => {
    const dob = parseIsoDateOnly('2004-05-14')!;
    expect(validatePasswordStrength('short1A')).not.toBeNull();
    expect(validatePasswordStrength('alllowercase1')).not.toBeNull();
    expect(validatePasswordStrength('ALLUPPERCASE1')).not.toBeNull();
    expect(validatePasswordStrength('NoDigitsHere')).not.toBeNull();
    expect(validatePasswordStrength('StrongPass1')).toBeNull();

    expect(() =>
      assertNewPasswordAllowed({
        currentPassword: 'StrongPass1',
        newPassword: 'StrongPass1',
        studentDateOfBirth: dob,
      })
    ).toThrow(ValidationError);

    expect(() =>
      assertNewPasswordAllowed({
        currentPassword: 'OtherPass1',
        newPassword: '14052004',
        studentDateOfBirth: dob,
      })
    ).toThrow('New password must not match your date of birth');

    expect(() =>
      assertNewPasswordAllowed({
        currentPassword: 'OtherPass1',
        newPassword: '2004-05-14',
        studentDateOfBirth: dob,
      })
    ).toThrow('New password must not match your date of birth');

    expect(() =>
      assertNewPasswordAllowed({
        currentPassword: '14052004',
        newPassword: 'CampusStrong1',
        studentDateOfBirth: dob,
      })
    ).not.toThrow();
  });
});
