export const PASSWORD_STRENGTH_ERROR =
  'Password must be at least 8 characters and include uppercase, lowercase, and a number.';

export function validateNewPasswordInput(opts: {
  readonly currentPassword: string;
  readonly newPassword: string;
  readonly confirmPassword: string;
}): { current?: string; next?: string; confirm?: string } {
  const errors: { current?: string; next?: string; confirm?: string } = {};
  if (!opts.currentPassword) {
    errors.current = 'Enter your current password.';
  }
  if (opts.newPassword.length < 8) {
    errors.next = 'New password must be at least 8 characters.';
  } else if (
    !/[a-z]/.test(opts.newPassword) ||
    !/[A-Z]/.test(opts.newPassword) ||
    !/\d/.test(opts.newPassword)
  ) {
    errors.next = PASSWORD_STRENGTH_ERROR;
  } else if (opts.newPassword === opts.currentPassword) {
    errors.next = 'New password must differ from current password.';
  }
  if (opts.confirmPassword !== opts.newPassword) {
    errors.confirm = 'Passwords do not match.';
  }
  return errors;
}
