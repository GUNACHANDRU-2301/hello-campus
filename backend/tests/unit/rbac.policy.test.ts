import type { NextFunction, Request, Response } from 'express';

import { SYSTEM_ROLES } from '../../prisma/seedCatalog';
import { ForbiddenError, UnauthorizedError } from '../../src/errors/AppError';
import {
  hasAllPermissions,
  hasAnyRole,
  requirePermissions,
  requireRoles,
} from '../../src/middleware/rbacMiddleware';
import type { AuthenticatedUser } from '../../src/modules/auth/auth.types';
import { createClassesService } from '../../src/modules/classes/classes.service';
import { createDepartmentsService } from '../../src/modules/departments/departments.service';

const makeActor = (roleCode: string, scopeDeptId = ''): AuthenticatedUser => ({
  id: `u-${roleCode}`,
  email: `${roleCode.toLowerCase()}@campus.edu`,
  fullName: roleCode,
  isActive: true,
  tokenVersion: 0,
  mustRotatePassword: false,
  roles: [roleCode],
  permissions: SYSTEM_ROLES.find((r) => r.code === roleCode)?.permissions ?? [],
  assignments: scopeDeptId
    ? [
        {
          roleCode,
          displayName: roleCode,
          scopeType: 'DEPARTMENT',
          scopeId: scopeDeptId,
          isWebOnly: true,
        },
      ]
    : [],
});

describe('RBAC helpers, seed permissions & service boundaries', () => {
  it('evaluates role and permission membership strictly', () => {
    expect(hasAnyRole(['STUDENT'], ['FACULTY', 'SUPER_ADMIN'])).toBe(false);
    expect(hasAnyRole(['DEPARTMENT_ADMIN', 'FACULTY'], ['DEPARTMENT_ADMIN'])).toBe(true);
    expect(hasAllPermissions(['auth:self', 'roles:read'], ['roles:read'])).toBe(true);
    expect(hasAllPermissions(['auth:self'], ['roles:write'])).toBe(false);
  });

  it('excludes classes:write and departments:write from HOD seed while keeping Campus Admins enabled', () => {
    const hodPerms = SYSTEM_ROLES.find((r) => r.code === 'DEPARTMENT_ADMIN')?.permissions ?? [];
    const caPerms = SYSTEM_ROLES.find((r) => r.code === 'COLLEGE_ADMIN')?.permissions ?? [];
    const saPerms = SYSTEM_ROLES.find((r) => r.code === 'SUPER_ADMIN')?.permissions ?? [];

    expect(hodPerms).not.toContain('classes:write');
    expect(hodPerms).not.toContain('departments:write');
    expect(hodPerms).toContain('classes:read');
    expect(hodPerms).toContain('users:write');
    expect(hodPerms).toContain('timetable:manage');
    expect(hodPerms).toContain('timetable:read_all');
    expect(hodPerms).toContain('calendar:write');
    expect(caPerms).toContain('classes:write');
    expect(caPerms).toContain('departments:write');
    expect(caPerms).toContain('timetable:read_all');
    expect(caPerms).not.toContain('timetable:manage');
    expect(saPerms).toContain('classes:write');
    expect(saPerms).toContain('departments:write');
    expect(saPerms).toContain('timetable:read_all');
    expect(saPerms).not.toContain('timetable:manage');
  });

  it('blocks HOD create/update on classes and departments at service layer even for own department', async () => {
    const classesRepo = {
      list: jest.fn().mockResolvedValue([]),
      findById: jest.fn().mockResolvedValue({
        id: 'c1',
        departmentId: 'dept-1',
        departmentCode: 'CS',
        code: 'CS-A',
        name: 'CS A',
        academicBatch: '2026',
        semester: 1,
        isActive: true,
      }),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };
    const deptsRepo = {
      list: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: 'd2', code: 'EC', name: 'ECE', isActive: true }),
      update: jest.fn().mockResolvedValue({ id: 'd1', code: 'CS', name: 'CSE', isActive: true }),
      remove: jest.fn().mockResolvedValue({ deletedId: 'd1', code: 'CS', name: 'CSE' }),
    };

    const classesSvc = createClassesService(classesRepo);
    const deptsSvc = createDepartmentsService(deptsRepo);
    const hod = makeActor('DEPARTMENT_ADMIN', 'dept-1');
    const cAdmin = makeActor('COLLEGE_ADMIN');

    await expect(
      classesSvc.create(hod, {
        departmentId: 'dept-1',
        code: 'X',
        name: 'X',
        academicBatch: '2026',
        semester: 1,
      })
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(classesSvc.update(hod, 'c1', { isActive: false })).rejects.toBeInstanceOf(
      ForbiddenError
    );
    await expect(deptsSvc.create(hod, { code: 'X', name: 'X' })).rejects.toBeInstanceOf(
      ForbiddenError
    );
    await expect(deptsSvc.update(hod, 'dept-1', { isActive: false })).rejects.toBeInstanceOf(
      ForbiddenError
    );
    await expect(classesSvc.remove(hod, 'c1')).rejects.toBeInstanceOf(ForbiddenError);
    await expect(deptsSvc.remove(hod, 'dept-1')).rejects.toBeInstanceOf(ForbiddenError);

    await classesSvc.list(hod, {});
    expect(classesRepo.list).toHaveBeenCalledWith({ departmentIds: ['dept-1'] });
    await expect(classesSvc.list(hod, { departmentId: 'dept-other' })).rejects.toBeInstanceOf(
      ForbiddenError
    );

    await expect(deptsSvc.create(cAdmin, { code: 'EC', name: 'ECE' })).resolves.toMatchObject({
      code: 'EC',
    });
  });

  it('rejects unauthenticated requests with 401 and unauthorized roles with 403', () => {
    const nextUnauth = jest.fn() as jest.MockedFunction<NextFunction>;
    requireRoles('SUPER_ADMIN')({} as Request, {} as Response, nextUnauth);
    expect(nextUnauth.mock.calls[0]?.[0]).toBeInstanceOf(UnauthorizedError);

    const nextForbidden = jest.fn() as jest.MockedFunction<NextFunction>;
    const req = {
      headers: { 'x-user-role': 'SUPER_ADMIN' },
      body: { role: 'SUPER_ADMIN' },
      authUser: makeActor('STUDENT'),
    } as unknown as Request;

    requirePermissions('roles:write')(req, {} as Response, nextForbidden);
    expect(nextForbidden.mock.calls[0]?.[0]).toBeInstanceOf(ForbiddenError);
  });
});
