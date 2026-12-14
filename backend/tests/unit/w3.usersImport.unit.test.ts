import { randomUUID } from 'node:crypto';

import { ForbiddenError, ValidationError } from '../../src/errors/AppError';
import { validatePasswordStrength } from '../../src/modules/auth/auth.policy';
import type { AuthenticatedUser } from '../../src/modules/auth/auth.types';
import {
  buildCsvTemplate,
  generateTemporaryPassword,
  parseCsvDob,
  parseCsvRecords,
  sanitizeCsvCell,
} from '../../src/modules/users/users.csv';
import { validateParsedCsv } from '../../src/modules/users/users.csvValidate';
import type {
  ProvisionedUserRecord,
  UsersRepository,
} from '../../src/modules/users/users.repository';
import { createUsersService } from '../../src/modules/users/users.service';

function makeActor(role: string, deptId?: string): AuthenticatedUser {
  return {
    id: randomUUID(),
    email: `${role.toLowerCase()}@campus.edu`,
    fullName: role,
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles: [role],
    permissions: ['users:read', 'users:write'],
    assignments: deptId
      ? [
          {
            roleCode: role,
            displayName: role,
            scopeType: 'DEPARTMENT',
            scopeId: deptId,
            isWebOnly: true,
          },
        ]
      : [],
  };
}

function makeTarget(opts: {
  id?: string;
  roles: string[];
  deptId?: string;
  isFaculty?: boolean;
  isWebOnly?: boolean;
}): ProvisionedUserRecord {
  return {
    id: opts.id ?? randomUUID(),
    email: 'target@campus.edu',
    fullName: 'Target User',
    isActive: true,
    mustRotatePassword: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    roles: opts.roles,
    assignments: opts.roles.map((r) => ({
      roleCode: r,
      displayName: r,
      scopeType: opts.deptId ? 'DEPARTMENT' : 'CAMPUS',
      scopeId: opts.deptId ?? '',
      isWebOnly: Boolean(opts.isWebOnly),
    })),
    ...(!opts.isFaculty && opts.deptId
      ? {
          student: {
            id: randomUUID(),
            rollNumber: '26CS01',
            departmentId: opts.deptId,
            classId: randomUUID(),
          },
        }
      : {}),
    ...(opts.isFaculty && opts.deptId
      ? {
          faculty: {
            id: randomUUID(),
            staffId: 'FAC01',
            initials: 'TU',
            departmentIds: [opts.deptId],
          },
        }
      : {}),
  };
}

describe('Step W3 Users CSV Import & Lifecycle Unit Tests', () => {
  it('parses DDMMYYYY and YYYY-MM-DD DOBs and rejects impossible calendar dates', () => {
    const d1 = parseCsvDob('14052004');
    const d2 = parseCsvDob('2004-05-14');
    expect(d1?.toISOString().slice(0, 10)).toBe('2004-05-14');
    expect(d2?.toISOString().slice(0, 10)).toBe('2004-05-14');
    expect(parseCsvDob('31022004')).toBeNull();
    expect(parseCsvDob('1930-01-01')).toBeNull();
  });

  it('neutralizes formula-injection cells and builds valid CSV templates', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('+1+2')).toBe("'+1+2");
    expect(sanitizeCsvCell('-cmd')).toBe("'-cmd");
    expect(sanitizeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    const stuCsv = buildCsvTemplate('STUDENT');
    const parsed = parseCsvRecords(Buffer.from(stuCsv, 'utf8'));
    expect(parsed.headers).toContain('rollNumber');
    expect(parsed.rows).toHaveLength(1);
    expect(validatePasswordStrength(generateTemporaryPassword())).toBeNull();
  });

  it('rejects malformed, oversized (>1000 rows), or formula-injected CSV inputs', () => {
    expect(() => parseCsvRecords(Buffer.from('email,fullName\0'))).toThrow(ValidationError);
    expect(() => parseCsvRecords(Buffer.from('email,fullName\n"unclosed'))).toThrow(
      ValidationError
    );
    const overLimit = ['email,fullName,rollNumber,dateOfBirth,departmentCode,classCode'];
    for (let i = 0; i < 1001; i += 1) {
      overLimit.push(`s${i}@campus.edu,Student ${i},R${i},14052004,CS,CS-A`);
    }
    expect(() => parseCsvRecords(Buffer.from(overLimit.join('\n')))).toThrow(/1000 rows/);

    const csvWithErrors = [
      'email,fullName,rollNumber,dateOfBirth,departmentCode,classCode',
      'a@campus.edu,=EVIL(),26CS01,14052004,CS,CS-A',
      'b@campus.edu,Valid Name,26CS02,14052004,CS,CS-A',
      'b@campus.edu,Dup Email,26CS03,14052004,CS,CS-A',
      'c@campus.edu,Dup Code,26CS02,14052004,CS,CS-A',
    ].join('\n');
    const validated = validateParsedCsv(parseCsvRecords(Buffer.from(csvWithErrors)), 'STUDENT');
    expect(validated.studentRows).toHaveLength(1);
    expect(validated.errors).toHaveLength(3);
  });

  it('enforces HOD department scope and Super-Admin-only admin account actions', async () => {
    const deptA = randomUUID();
    const deptB = randomUUID();
    const hodActor = makeActor('DEPARTMENT_ADMIN', deptA);
    const collegeAdmin = makeActor('COLLEGE_ADMIN');
    const superAdmin = makeActor('SUPER_ADMIN');

    const usersMap = new Map<string, ProvisionedUserRecord>();
    const stuA = makeTarget({ roles: ['STUDENT'], deptId: deptA });
    const stuB = makeTarget({ roles: ['STUDENT'], deptId: deptB });
    const hodTarget = makeTarget({ roles: ['DEPARTMENT_ADMIN'], deptId: deptA, isWebOnly: true });
    const facTarget = makeTarget({ roles: ['FACULTY'], deptId: deptA, isFaculty: true });
    const caTarget = makeTarget({ roles: ['COLLEGE_ADMIN'], isWebOnly: true });
    const saTarget = makeTarget({ id: superAdmin.id, roles: ['SUPER_ADMIN'], isWebOnly: true });
    [stuA, stuB, facTarget, hodTarget, caTarget, saTarget].forEach((u) => usersMap.set(u.id, u));

    const repo: UsersRepository = {
      list: () => Promise.resolve([]),
      findById: (id) => Promise.resolve(usersMap.get(id) ?? null),
      createUser: () => Promise.reject(new Error('unused')),
      unlockAccount: (_actor, id) => Promise.resolve(usersMap.get(id)!),
      resetPassword: ({ targetUserId }) => Promise.resolve(usersMap.get(targetUserId)!),
      setActiveState: ({ targetUserId, isActive }) =>
        Promise.resolve({ ...usersMap.get(targetUserId)!, isActive }),
      updateStudentDetails: ({ targetUserId, fullName, rollNumber }) => {
        const cur = usersMap.get(targetUserId)!;
        return Promise.resolve({
          ...cur,
          ...(fullName ? { fullName } : {}),
          ...(cur.student && rollNumber
            ? { student: { ...cur.student, rollNumber } }
            : {}),
        });
      },
    };

    const service = createUsersService(repo);
    await expect(service.unlockUser(hodActor, stuA.id)).resolves.toMatchObject({ id: stuA.id });
    await expect(service.unlockUser(hodActor, stuB.id)).rejects.toThrow(ForbiddenError);
    await expect(service.deactivateUser(hodActor, hodTarget.id)).rejects.toThrow(ForbiddenError);
    await expect(service.resetUserPassword(collegeAdmin, hodTarget.id)).rejects.toThrow(
      ForbiddenError
    );
    await expect(service.deactivateUser(collegeAdmin, caTarget.id)).rejects.toThrow(ForbiddenError);
    await expect(service.deactivateUser(superAdmin, superAdmin.id)).rejects.toThrow(
      ValidationError
    );
    await expect(service.resetUserPassword(superAdmin, caTarget.id)).resolves.toMatchObject({
      generated: true,
    });
    await expect(
      service.updateStudentDetails(hodActor, stuA.id, { fullName: 'Updated A', rollNumber: '25CS99' })
    ).resolves.toMatchObject({ id: stuA.id, fullName: 'Updated A' });
    await expect(
      service.updateStudentDetails(hodActor, stuB.id, { fullName: 'Cross Dept' })
    ).rejects.toThrow(ForbiddenError);
    await expect(
      service.updateStudentDetails(superAdmin, facTarget.id, { fullName: 'Not Student' })
    ).rejects.toThrow(ValidationError);
  });
});
