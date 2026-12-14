import type { AuthUserDto } from "../api/types";

export type WebPortalRole =
  "SUPER_ADMIN" | "COLLEGE_ADMIN" | "DEPARTMENT_ADMIN" | "MOBILE_ONLY";

const ALLOWED_WEB_ROLES = [
  "SUPER_ADMIN",
  "COLLEGE_ADMIN",
  "DEPARTMENT_ADMIN",
] as const;

export function getPrimaryWebRole(
  user: AuthUserDto | null | undefined,
): WebPortalRole {
  if (!user) return "MOBILE_ONLY";
  if (user.roles.includes("SUPER_ADMIN")) return "SUPER_ADMIN";
  if (user.roles.includes("COLLEGE_ADMIN")) return "COLLEGE_ADMIN";
  if (user.roles.includes("DEPARTMENT_ADMIN")) return "DEPARTMENT_ADMIN";
  return "MOBILE_ONLY";
}

export function isWebAdminAuthorized(
  user: AuthUserDto | null | undefined,
): boolean {
  if (!user) return false;
  return user.roles.some((r) =>
    (ALLOWED_WEB_ROLES as readonly string[]).includes(r),
  );
}

export function isCampusWideAdmin(
  user: AuthUserDto | null | undefined,
): boolean {
  if (!user) return false;
  return (
    user.roles.includes("SUPER_ADMIN") || user.roles.includes("COLLEGE_ADMIN")
  );
}

export function getHodDepartmentIds(
  user: AuthUserDto | null | undefined,
): readonly string[] {
  if (!user) return [];
  return user.assignments
    .filter(
      (a) =>
        a.roleCode === "DEPARTMENT_ADMIN" &&
        a.scopeType === "DEPARTMENT" &&
        a.scopeId,
    )
    .map((a) => a.scopeId);
}

export function formatRoleLabel(role: WebPortalRole): string {
  if (role === "SUPER_ADMIN") return "Super Admin";
  if (role === "COLLEGE_ADMIN") return "College Admin";
  if (role === "DEPARTMENT_ADMIN") return "Head of Department";
  return "Mobile App Role";
}

export function canAccessEventsSection(
  user: AuthUserDto | null | undefined,
): boolean {
  if (!isWebAdminAuthorized(user) || !user) return false;
  return (
    user.permissions.includes("event:read") ||
    user.permissions.includes("event:manage_department") ||
    user.permissions.includes("event:manage_college") ||
    user.permissions.includes("event:approve")
  );
}
