import { ForbiddenError } from '../errors/AppError';
import type { AuthenticatedUser } from '../modules/auth/auth.types';

/** True for institution-wide administrators who operate across all departments. */
export function isCampusAdmin(user: AuthenticatedUser): boolean {
  return user.roles.includes('SUPER_ADMIN') || user.roles.includes('COLLEGE_ADMIN');
}

/** Collects department IDs explicitly assigned to an HOD (`DEPARTMENT_ADMIN`). */
export function getHodDepartmentIds(user: AuthenticatedUser): readonly string[] {
  const ids = new Set<string>();
  for (const item of user.assignments) {
    if (item.roleCode === 'DEPARTMENT_ADMIN' && item.scopeType === 'DEPARTMENT' && item.scopeId) {
      ids.add(item.scopeId);
    }
  }
  return [...ids];
}

/** Ensures caller is either a Campus Admin or an HOD scoped to `departmentId`. */
export function assertDepartmentScope(user: AuthenticatedUser, departmentId: string): void {
  if (isCampusAdmin(user)) return;
  if (user.roles.includes('DEPARTMENT_ADMIN') && getHodDepartmentIds(user).includes(departmentId)) {
    return;
  }
  throw new ForbiddenError('Access is restricted to your own department');
}
