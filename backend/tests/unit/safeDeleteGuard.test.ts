import { ConflictError, ForbiddenError } from '../../src/errors/AppError';
import { formatReferenceBlockers, throwIfReferenced } from '../../src/lib/safeDeleteGuard';
import type { AuthenticatedUser } from '../../src/modules/auth/auth.types';
import { createClassesService } from '../../src/modules/classes/classes.service';
import { createDepartmentsService } from '../../src/modules/departments/departments.service';

function makeActor(roleCode: string, deptId = ''): AuthenticatedUser {
  return {
    id: `user-${roleCode.toLowerCase()}`,
    email: `${roleCode.toLowerCase()}@campus.edu`,
    fullName: roleCode,
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles: [roleCode],
    permissions: ['departments:write', 'classes:write'],
    assignments: deptId
      ? [
          {
            roleCode,
            displayName: roleCode,
            scopeType: 'DEPARTMENT',
            scopeId: deptId,
            isWebOnly: true,
          },
        ]
      : [],
  };
}

describe('Safe Delete Guard & Service Authorization Unit Tests', () => {
  it('formats zero vs singular vs plural blockers and advises deactivation on conflict', () => {
    expect(
      formatReferenceBlockers([
        { label: 'student', count: 0 },
        { label: 'class', pluralLabel: 'classes', count: 1 },
        { label: 'faculty link', count: 3 },
      ])
    ).toEqual(['1 class', '3 faculty links']);

    expect(() =>
      throwIfReferenced('class', 'CS-A', 'CS Section A', [{ label: 'student', count: 0 }])
    ).not.toThrow();

    let caught: unknown;
    try {
      throwIfReferenced('class', 'CS-A', 'CS Section A', [
        { label: 'student', count: 2 },
        { label: 'timetable', count: 1 },
        { label: 'notification', count: 4 },
      ]);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ConflictError);
    expect((caught as ConflictError).message).toContain('2 students');
    expect((caught as ConflictError).message).toContain('1 timetable');
    expect((caught as ConflictError).message).toContain('4 notifications');
    expect((caught as ConflictError).message).toContain('Deactivate it instead.');
  });

  it('allows only SUPER_ADMIN and COLLEGE_ADMIN to delete departments and classes', async () => {
    const deptRepo = {
      list: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest
        .fn()
        .mockResolvedValue({ deletedId: 'd1', code: 'CS', name: 'Computer Science' }),
    };
    const classRepo = {
      list: jest.fn(),
      findById: jest.fn().mockResolvedValue({
        id: 'c1',
        departmentId: 'd1',
        departmentCode: 'CS',
        code: 'CS-A',
        name: 'CS Section A',
        academicBatch: '2026',
        semester: 1,
        isActive: true,
      }),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn().mockResolvedValue({ deletedId: 'c1', code: 'CS-A', name: 'CS Section A' }),
    };

    const deptSvc = createDepartmentsService(deptRepo);
    const classSvc = createClassesService(classRepo);
    const hod = makeActor('DEPARTMENT_ADMIN', 'd1');

    await expect(deptSvc.remove(hod, 'd1')).rejects.toBeInstanceOf(ForbiddenError);
    await expect(classSvc.remove(hod, 'c1')).rejects.toBeInstanceOf(ForbiddenError);
    expect(deptRepo.remove).not.toHaveBeenCalled();
    expect(classRepo.remove).not.toHaveBeenCalled();

    await expect(deptSvc.remove(makeActor('COLLEGE_ADMIN'), 'd1', 'req-1')).resolves.toMatchObject({
      deletedId: 'd1',
      code: 'CS',
    });
    await expect(classSvc.remove(makeActor('SUPER_ADMIN'), 'c1', 'req-2')).resolves.toMatchObject({
      deletedId: 'c1',
      code: 'CS-A',
    });
  });
});
