export interface RoleAssignmentDto {
  readonly roleCode: string;
  readonly displayName: string;
  readonly scopeType: string;
  readonly scopeId: string;
  readonly isWebOnly: boolean;
}

export interface AuthUserDto {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly department?: string;
  readonly classOrSection?: string;
  readonly rollOrStaffId?: string;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
  readonly mustRotatePassword: boolean;
  readonly assignments: readonly RoleAssignmentDto[];
}

export interface LoginResponseDto {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly tokenType: "Bearer";
  readonly expiresIn: string;
  readonly user: AuthUserDto;
}

export interface DepartmentDto {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly isActive: boolean;
}

export interface ClassSectionDto {
  readonly id: string;
  readonly departmentId: string;
  readonly departmentCode: string;
  readonly code: string;
  readonly name: string;
  readonly academicBatch: string;
  readonly semester: number;
  readonly isActive: boolean;
}

export interface ProvisionedUserDto {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly isActive: boolean;
  readonly mustRotatePassword?: boolean;
  readonly roles: readonly string[];
  readonly assignments?: readonly RoleAssignmentDto[];
  readonly student?: {
    readonly id: string;
    readonly rollNumber: string;
    readonly departmentId: string;
    readonly classId: string;
  };
  readonly faculty?: {
    readonly id: string;
    readonly staffId: string;
    readonly initials: string;
    readonly departmentIds: readonly string[];
  };
}

export interface RoleSummaryDto {
  readonly id: string;
  readonly code: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly isSystem: boolean;
  readonly isWebOnly: boolean;
  readonly permissions: readonly string[];
}

export type CreateUserPayload =
  | {
      readonly accountType: "STUDENT";
      readonly email: string;
      readonly fullName: string;
      readonly rollNumber: string;
      readonly dateOfBirth: string;
      readonly departmentId: string;
      readonly classId: string;
    }
  | {
      readonly accountType: "FACULTY";
      readonly email: string;
      readonly fullName: string;
      readonly staffId: string;
      readonly initials: string;
      readonly designation?: string;
      readonly password: string;
      readonly departmentIds: readonly string[];
    }
  | {
      readonly accountType: "DEPARTMENT_ADMIN";
      readonly email: string;
      readonly fullName: string;
      readonly password: string;
      readonly departmentId: string;
    }
  | {
      readonly accountType: "COLLEGE_ADMIN" | "SUPER_ADMIN";
      readonly email: string;
      readonly fullName: string;
      readonly password: string;
    };

export interface AssignRolePayload {
  readonly targetUserId: string;
  readonly roleCode: string;
  readonly scopeType: "CAMPUS" | "DEPARTMENT" | "HOSTEL" | "CLASS";
  readonly scopeId: string;
}
