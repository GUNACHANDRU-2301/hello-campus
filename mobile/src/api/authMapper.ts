import type { AuthSession, UserRole } from '../repositories/types';

export interface BackendAuthUserDto {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly department?: string;
  readonly classOrSection?: string;
  readonly rollOrStaffId?: string;
  readonly mustRotatePassword?: boolean;
  readonly roles: readonly string[];
  readonly assignments?: readonly {
    readonly roleCode: string;
    readonly scopeType: string;
    readonly scopeId: string;
    readonly isWebOnly: boolean;
  }[];
}

export interface BackendLoginResponseDto {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly user: BackendAuthUserDto;
}

/** Maps authoritative backend role codes strictly from the server response into mobile navigator roles. */
export function mapServerRolesToMobileRole(roles: readonly string[]): UserRole {
  if (roles.includes('STUDENT')) return 'student';
  if (roles.includes('FACULTY')) return 'faculty';
  return 'admin';
}

export function mapBackendUserToSession(
  user: BackendAuthUserDto,
  accessToken: string
): AuthSession {
  return {
    accessToken,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: mapServerRolesToMobileRole(user.roles),
      department: user.department ?? 'Campus',
      classOrSection: user.classOrSection,
      rollOrStaffId: user.rollOrStaffId,
      mustRotatePassword: Boolean(user.mustRotatePassword),
    },
  };
}
