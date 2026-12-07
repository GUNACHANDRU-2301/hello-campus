import { webApiRequest } from "./apiClient";
import type {
  AssignRolePayload,
  ClassSectionDto,
  CreateUserPayload,
  DepartmentDto,
  LoginResponseDto,
  ProvisionedUserDto,
  RoleAssignmentDto,
  RoleSummaryDto,
} from "./types";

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

  listRoles: (): Promise<readonly RoleSummaryDto[]> =>
    webApiRequest<{ roles: RoleSummaryDto[] }>("/api/v1/roles").then(
      (r) => r.roles,
    ),

  assignRole: (payload: AssignRolePayload): Promise<RoleAssignmentDto> =>
    webApiRequest<{ assignment: RoleAssignmentDto }>("/api/v1/roles/assign", {
      method: "POST",
      body: payload,
    }).then((r) => r.assignment),
};
