import { ForbiddenError } from '../../src/errors/AppError';
import {
  assertDepartmentScope,
  getHodDepartmentIds,
  isCampusAdmin,
} from '../../src/middleware/scopeHelpers';
import type { AuthenticatedUser } from '../../src/modules/auth/auth.types';

function makeUser(roles: string[], deptIds: string[] = []): AuthenticatedUser {
  return {
    id: 'u-1',
    email: 'u@campus.edu',
    fullName: 'Test User',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles,
    permissions: [],
    assignments: deptIds.map((id) => ({
      roleCode: 'DEPARTMENT_ADMIN',
      displayName: 'HOD',
      scopeType: 'DEPARTMENT',
      scopeId: id,
      isWebOnly: true,
    })),
  };
}

describe('scopeHelpers', () => {
  it('allows campus admins across any department', () => {
    const admin = makeUser(['COLLEGE_ADMIN']);
    expect(isCampusAdmin(admin)).toBe(true);
    expect(() => assertDepartmentScope(admin, 'dept-any')).not.toThrow();
  });

  it('restricts HOD strictly to assigned departments', () => {
    const hod = makeUser(['DEPARTMENT_ADMIN'], ['dept-cs']);
    expect(isCampusAdmin(hod)).toBe(false);
    expect(getHodDepartmentIds(hod)).toEqual(['dept-cs']);
    expect(() => assertDepartmentScope(hod, 'dept-cs')).not.toThrow();
    expect(() => assertDepartmentScope(hod, 'dept-math')).toThrow(ForbiddenError);
  });
});
