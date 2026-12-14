import { webApiRequest } from "./apiClient";
import type {
  AssignRolePayload,
  CalendarDayDto,
  ClassDependenciesDto,
  ClassSectionDto,
  CreateUserPayload,
  DeletedEntityDto,
  DepartmentDto,
  LoginResponseDto,
  ProvisionedUserDto,
  RoleAssignmentDto,
  RoleSummaryDto,
  TimetableAuditDto,
  TimetableBreakDto,
  TimetableConfigDto,
  TimetablePeriodDto,
  TimetableRecordDto,
  TimetableSlotInputPayload,
  TimetableVersionSummaryDto,
  UpsertCalendarDayResponseDto,
} from "./types";
import { usersLifecycleApi } from "./usersEndpoints";

export const adminApi = {
  login: (identifier: string, password: string): Promise<LoginResponseDto> =>
    webApiRequest<LoginResponseDto>("/api/v1/auth/login", {
      method: "POST",
      auth: false,
      body: {
        identifier: identifier.trim(),
        password,
        deviceLabel: "admin-web",
      },
    }),

  logout: (refreshToken: string | null): Promise<void> =>
    webApiRequest<{ message: string }>("/api/v1/auth/logout", {
      method: "POST",
      body: refreshToken ? { refreshToken } : {},
    }).then(() => undefined),

  changePassword: (
    currentPassword: string,
    newPassword: string,
  ): Promise<void> =>
    webApiRequest<{ message: string }>("/api/v1/auth/change-password", {
      method: "POST",
      body: { currentPassword, newPassword },
    }).then(() => undefined),

  listDepartments: (): Promise<readonly DepartmentDto[]> =>
    webApiRequest<{ departments: DepartmentDto[] }>("/api/v1/departments").then(
      (r) => r.departments,
    ),

  createDepartment: (input: {
    readonly code: string;
    readonly name: string;
  }): Promise<DepartmentDto> =>
    webApiRequest<{ department: DepartmentDto }>("/api/v1/departments", {
      method: "POST",
      body: input,
    }).then((r) => r.department),

  updateDepartment: (
    id: string,
    input: { readonly name?: string; readonly isActive?: boolean },
  ): Promise<DepartmentDto> =>
    webApiRequest<{ department: DepartmentDto }>(`/api/v1/departments/${id}`, {
      method: "PATCH",
      body: input,
    }).then((r) => r.department),

  deleteDepartment: (id: string): Promise<DeletedEntityDto> =>
    webApiRequest<DeletedEntityDto>(`/api/v1/departments/${id}`, {
      method: "DELETE",
    }),

  listClasses: (departmentId?: string): Promise<readonly ClassSectionDto[]> => {
    const qs = departmentId
      ? `?departmentId=${encodeURIComponent(departmentId)}`
      : "";
    return webApiRequest<{ classes: ClassSectionDto[] }>(
      `/api/v1/classes${qs}`,
    ).then((r) => r.classes);
  },

  createClass: (input: {
    readonly departmentId: string;
    readonly code: string;
    readonly name: string;
    readonly academicBatch: string;
    readonly semester: number;
  }): Promise<ClassSectionDto> =>
    webApiRequest<{ class: ClassSectionDto }>("/api/v1/classes", {
      method: "POST",
      body: input,
    }).then((r) => r.class),

  updateClass: (
    id: string,
    input: {
      readonly code?: string;
      readonly name?: string;
      readonly academicBatch?: string;
      readonly semester?: number;
      readonly isActive?: boolean;
    },
  ): Promise<ClassSectionDto> =>
    webApiRequest<{ class: ClassSectionDto }>(`/api/v1/classes/${id}`, {
      method: "PATCH",
      body: input,
    }).then((r) => r.class),

  getClassDependencies: (id: string): Promise<ClassDependenciesDto> =>
    webApiRequest<{ dependencies: ClassDependenciesDto }>(
      `/api/v1/classes/${id}/dependencies`,
    ).then((r) => r.dependencies),

  deleteClass: (id: string): Promise<DeletedEntityDto> =>
    webApiRequest<DeletedEntityDto>(`/api/v1/classes/${id}`, {
      method: "DELETE",
    }),

  listUsers: (
    departmentId?: string,
  ): Promise<readonly ProvisionedUserDto[]> => {
    const qs = departmentId
      ? `?departmentId=${encodeURIComponent(departmentId)}`
      : "";
    return webApiRequest<{ users: ProvisionedUserDto[] }>(
      `/api/v1/users${qs}`,
    ).then((r) => r.users);
  },

  createUser: (payload: CreateUserPayload): Promise<ProvisionedUserDto> =>
    webApiRequest<{ user: ProvisionedUserDto }>("/api/v1/users", {
      method: "POST",
      body: payload,
    }).then((r) => r.user),

  ...usersLifecycleApi,

  listRoles: (): Promise<readonly RoleSummaryDto[]> =>
    webApiRequest<{ roles: RoleSummaryDto[] }>("/api/v1/roles").then(
      (r) => r.roles,
    ),

  assignRole: (payload: AssignRolePayload): Promise<RoleAssignmentDto> =>
    webApiRequest<{ assignment: RoleAssignmentDto }>("/api/v1/roles/assign", {
      method: "POST",
      body: payload,
    }).then((r) => r.assignment),

  getTimetableConfig: (classId: string): Promise<TimetableConfigDto> =>
    webApiRequest<{ config: TimetableConfigDto }>(
      `/api/v1/timetables/classes/${classId}/config`,
    ).then((r) => r.config),

  upsertTimetableConfig: (
    classId: string,
    input: {
      readonly dayOrderCycleLength: number;
      readonly periodsPerDay: number;
      readonly periods: readonly TimetablePeriodDto[];
      readonly breaks: readonly TimetableBreakDto[];
    },
  ): Promise<TimetableConfigDto> =>
    webApiRequest<{ config: TimetableConfigDto }>(
      `/api/v1/timetables/classes/${classId}/config`,
      { method: "PUT", body: input },
    ).then((r) => r.config),

  getPublishedTimetable: (
    classId: string,
    academicTerm?: string,
  ): Promise<{
    readonly config: TimetableConfigDto | null;
    readonly timetable: TimetableRecordDto | null;
  }> => {
    const qs = academicTerm
      ? `?academicTerm=${encodeURIComponent(academicTerm)}`
      : "";
    return webApiRequest<{
      config: TimetableConfigDto | null;
      timetable: TimetableRecordDto | null;
    }>(`/api/v1/timetables/classes/${classId}${qs}`);
  },

  getTimetableDraft: (
    classId: string,
    academicTerm?: string,
  ): Promise<TimetableRecordDto | null> => {
    const qs = academicTerm
      ? `?academicTerm=${encodeURIComponent(academicTerm)}`
      : "";
    return webApiRequest<{ draft: TimetableRecordDto | null }>(
      `/api/v1/timetables/classes/${classId}/draft${qs}`,
    ).then((r) => r.draft);
  },

  saveTimetableDraft: (
    classId: string,
    input: {
      readonly academicTerm: string;
      readonly slots: readonly TimetableSlotInputPayload[];
    },
  ): Promise<TimetableRecordDto> =>
    webApiRequest<{ draft: TimetableRecordDto }>(
      `/api/v1/timetables/classes/${classId}/draft`,
      { method: "PUT", body: input },
    ).then((r) => r.draft),

  publishTimetable: (timetableId: string): Promise<TimetableRecordDto> =>
    webApiRequest<{ timetable: TimetableRecordDto }>(
      `/api/v1/timetables/${timetableId}/publish`,
      { method: "POST" },
    ).then((r) => r.timetable),

  listTimetableAudits: (
    classId: string,
  ): Promise<readonly TimetableAuditDto[]> =>
    webApiRequest<{ audits: TimetableAuditDto[] }>(
      `/api/v1/timetables/classes/${classId}/audit`,
    ).then((r) => r.audits),

  listTimetableVersions: (
    classId: string,
  ): Promise<readonly TimetableVersionSummaryDto[]> =>
    webApiRequest<{ versions: TimetableVersionSummaryDto[] }>(
      `/api/v1/timetables/classes/${classId}/versions`,
    ).then((r) => r.versions),

  listCalendarDays: (params?: {
    readonly from?: string;
    readonly to?: string;
    readonly departmentId?: string;
  }): Promise<readonly CalendarDayDto[]> => {
    const sp = new URLSearchParams();
    if (params?.from) sp.set("from", params.from);
    if (params?.to) sp.set("to", params.to);
    if (params?.departmentId) sp.set("departmentId", params.departmentId);
    const qs = sp.toString();
    return webApiRequest<{ days: CalendarDayDto[] }>(
      `/api/v1/calendar${qs ? `?${qs}` : ""}`,
    ).then((r) => r.days);
  },

  upsertCalendarDay: (input: {
    readonly date: string;
    readonly departmentId?: string | null;
    readonly dayOrder?: number | null;
    readonly isHoliday: boolean;
    readonly holidayReason?: string | null;
  }): Promise<CalendarDayDto> =>
    webApiRequest<UpsertCalendarDayResponseDto>("/api/v1/calendar", {
      method: "PUT",
      body: input,
    }).then((r) => {
      if (
        !r ||
        !r.calendarDay ||
        typeof r.calendarDay.isHoliday !== "boolean"
      ) {
        throw new Error("Unexpected calendar update response from server.");
      }
      return r.calendarDay;
    }),
};
