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

export interface DeletedEntityDto {
  readonly deletedId: string;
  readonly code: string;
  readonly name: string;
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

export interface ClassDependencyBreakdownDto {
  readonly students: number;
  readonly roleAssignments: number;
  readonly timetableConfigs: number;
  readonly timetables: number;
  readonly slots: number;
  readonly facultyLinks: number;
  readonly substitutions: number;
  readonly attendanceSessions: number;
  readonly attendanceRecords: number;
  readonly assignments: number;
  readonly assignmentSubmissions: number;
  readonly materials: number;
  readonly announcements: number;
  readonly announcementTargets: number;
  readonly eventTargets: number;
  readonly notifications: number;
  readonly auditRecords: number;
}

export interface ClassDependenciesDto {
  readonly classId: string;
  readonly code: string;
  readonly name: string;
  readonly canDelete: boolean;
  readonly totalDependencies: number;
  readonly summaryMessage: string | null;
  readonly breakdown: ClassDependencyBreakdownDto;
}

export interface ProvisionedUserDto {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly isActive: boolean;
  readonly mustRotatePassword?: boolean;
  readonly failedLoginAttempts?: number;
  readonly lockedUntil?: string | null;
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

export type SlotTypeValue =
  "THEORY" | "PRACTICAL" | "PROJECT" | "LIBRARY" | "FREE";

export type TimetableStatusValue = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export interface TimetablePeriodDto {
  readonly periodNumber: number;
  readonly startTime: string;
  readonly endTime: string;
}

export interface TimetableBreakDto {
  readonly afterPeriod: number;
  readonly label: string;
  readonly durationLabel: string;
  readonly startTime: string;
  readonly endTime: string;
}

export interface TimetableConfigDto {
  readonly id?: string;
  readonly classId?: string;
  readonly dayOrderCycleLength: number;
  readonly periodsPerDay: number;
  readonly periods: readonly TimetablePeriodDto[];
  readonly breaks: readonly TimetableBreakDto[];
}

export interface TimetableSlotFacultyDto {
  readonly facultyId: string;
  readonly initials: string;
  readonly fullName: string;
}

export interface TimetableSlotDto {
  readonly id?: string;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly slotType: SlotTypeValue;
  readonly courseTitle: string;
  readonly room: string;
  readonly batchOrSection: string | null;
  readonly faculty: readonly TimetableSlotFacultyDto[];
}

export interface TimetableSlotInputPayload {
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly slotType: SlotTypeValue;
  readonly courseTitle: string;
  readonly room: string;
  readonly batchOrSection?: string | null;
  readonly facultyIds: readonly string[];
}

export interface TimetableRecordDto {
  readonly id: string;
  readonly classId: string;
  readonly academicTerm: string;
  readonly version: number;
  readonly status: TimetableStatusValue;
  readonly publishedAt: string | null;
  readonly slots: readonly TimetableSlotDto[];
}

export interface TimetableVersionSummaryDto {
  readonly id: string;
  readonly classId: string;
  readonly academicTerm: string;
  readonly version: number;
  readonly status: TimetableStatusValue;
  readonly publishedAt: string | null;
  readonly createdAt: string;
}

export interface TimetableAuditDto {
  readonly id: string;
  readonly timetableId: string | null;
  readonly classId: string;
  readonly actorUserId: string | null;
  readonly actorName?: string | null;
  readonly action: string;
  readonly summary: string;
  readonly createdAt: string;
}

export interface CalendarDayDto {
  readonly id: string;
  readonly date: string;
  readonly scopeKey: string;
  readonly departmentId: string | null;
  readonly dayOrder: number | null;
  readonly isHoliday: boolean;
  readonly holidayReason: string | null;
}

export interface UpsertCalendarDayResponseDto {
  readonly calendarDay: CalendarDayDto;
}

export type {
  BulkAccountType,
  BulkImportCommitDto,
  BulkImportErrorDto,
  BulkImportPreviewDto,
  BulkImportPreviewRowDto,
  GeneratedFacultyCredentialDto,
} from "./userBulkTypes";

export interface ResetUserPasswordDto {
  readonly user: ProvisionedUserDto;
  readonly generated: boolean;
  readonly temporaryPassword?: string;
}
