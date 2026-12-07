export interface RoleAssignmentSummary {
  readonly roleCode: string;
  readonly displayName: string;
  readonly scopeType: string;
  readonly scopeId: string;
  readonly isWebOnly: boolean;
}

export interface AuthenticatedUser {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly department?: string;
  readonly classOrSection?: string;
  readonly rollOrStaffId?: string;
  readonly isActive: boolean;
  readonly tokenVersion: number;
  readonly mustRotatePassword: boolean;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
  readonly assignments: readonly RoleAssignmentSummary[];
}

export interface UserWithPasswordRecord extends AuthenticatedUser {
  readonly passwordHash: string;
  readonly failedLoginAttempts?: number;
  readonly lockedUntil?: Date | null;
  readonly studentDateOfBirth?: Date | null;
}

export interface RefreshTokenRecord {
  readonly id: string;
  readonly userId: string;
  readonly familyId: string;
  readonly tokenHash: string;
  readonly replacedById: string | null;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
  readonly deviceLabel: string | null;
}

export interface AuthTokenPairResponse {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly tokenType: 'Bearer';
  readonly expiresIn: string;
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly fullName: string;
    readonly department?: string;
    readonly classOrSection?: string;
    readonly rollOrStaffId?: string;
    readonly roles: readonly string[];
    readonly permissions: readonly string[];
    readonly mustRotatePassword: boolean;
    readonly assignments: readonly RoleAssignmentSummary[];
  };
}
