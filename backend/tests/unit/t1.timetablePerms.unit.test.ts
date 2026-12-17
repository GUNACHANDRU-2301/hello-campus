import { randomUUID } from 'node:crypto';

import { SYSTEM_ROLES } from '../../prisma/seedCatalog';
import { ForbiddenError, ValidationError } from '../../src/errors/AppError';
import type { AuthenticatedUser } from '../../src/modules/auth/auth.types';
import { createTimetablesService } from '../../src/modules/timetables/timetables.service';

function actor(roleCode: string, deptId = ''): AuthenticatedUser {
  return {
    id: `u-${roleCode}`,
    email: `${roleCode.toLowerCase()}@campus.edu`,
    fullName: roleCode,
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles: [roleCode],
    permissions: [
      ...(SYSTEM_ROLES.find((r) => r.code === roleCode)?.permissions ?? []),
      'timetable:manage',
    ],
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

const SAMPLE_CFG = {
  dayOrderCycleLength: 6,
  periodsPerDay: 1,
  periods: [{ periodNumber: 1, startTime: '09:00', endTime: '09:50' }],
  breaks: [],
};

describe('Step T1 Timetables Service HOD-Only Write Unit Tests', () => {
  const [deptA, deptB, clsA, clsB, ttA] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ];

  const repo = {
    findClassDepartment: (id: string) =>
      Promise.resolve(
        id === clsA
          ? { id: clsA, departmentId: deptA, code: 'A1' }
          : id === clsB
            ? { id: clsB, departmentId: deptB, code: 'B1' }
            : null
      ),
    findStudentClassId: () => Promise.resolve(null),
    findFacultyId: () => Promise.resolve(null),
    countExistingFaculty: () => Promise.resolve(0),
    facultyHasPublishedSlotInClass: () => Promise.resolve(false),
    getConfig: () => Promise.resolve({ id: 'cfg', classId: clsA, ...SAMPLE_CFG }),
    upsertConfig: jest.fn((_c, _u, input) =>
      Promise.resolve({ id: 'cfg', classId: clsA, ...input })
    ),
    getPublishedByClass: () => Promise.resolve(null),
    getDraftByClass: () => Promise.resolve(null),
    findTimetableById: (id: string) =>
      Promise.resolve(
        id === ttA
          ? {
              departmentId: deptA,
              timetable: {
                id: ttA,
                classId: clsA,
                academicTerm: '2026-EVEN',
                version: 1,
                status: 'DRAFT' as const,
                publishedAt: null,
                slots: [],
              },
            }
          : null
      ),
    getPublishedForFaculty: () => Promise.resolve([]),
    findOtherPublishedFacultySlots: () => Promise.resolve([]),
    saveDraft: jest.fn((_c, _u, input) =>
      Promise.resolve({
        id: ttA,
        classId: clsA,
        academicTerm: input.academicTerm,
        version: 1,
        status: 'DRAFT' as const,
        publishedAt: null,
        slots: [],
      })
    ),
    publishTimetable: jest.fn(() =>
      Promise.resolve({
        id: ttA,
        classId: clsA,
        academicTerm: '2026-EVEN',
        version: 1,
        status: 'PUBLISHED' as const,
        publishedAt: new Date().toISOString(),
        slots: [],
      })
    ),
    listAuditLogs: () => Promise.resolve([]),
    listClassVersions: () => Promise.resolve([]),
  };

  const svc = createTimetablesService(repo);
  const hodA = actor('DEPARTMENT_ADMIN', deptA);
  const cAdmin = actor('COLLEGE_ADMIN');
  const sAdmin = actor('SUPER_ADMIN');

  it('blocks SUPER_ADMIN and COLLEGE_ADMIN timetable writes even if timetable:manage is present', async () => {
    await expect(svc.upsertConfig(sAdmin, clsA, SAMPLE_CFG)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(svc.upsertConfig(cAdmin, clsA, SAMPLE_CFG)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      svc.saveDraft(sAdmin, clsA, { academicTerm: '2026-EVEN', slots: [] })
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      svc.saveDraft(cAdmin, clsA, { academicTerm: '2026-EVEN', slots: [] })
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(svc.publish(sAdmin, ttA)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(svc.publish(cAdmin, ttA)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('allows HOD own-department writes while keeping admin read access intact', async () => {
    await expect(svc.upsertConfig(hodA, clsA, SAMPLE_CFG)).resolves.toMatchObject({
      classId: clsA,
    });
    await expect(svc.upsertConfig(hodA, clsB, SAMPLE_CFG)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(svc.getDraftForClass(cAdmin, clsA)).resolves.toBeNull();
    await expect(svc.listClassVersions(sAdmin, clsB)).resolves.toEqual([]);
    await expect(svc.listAuditLogs(sAdmin, clsA)).resolves.toEqual([]);
  });

  it('rejects publishing a stale draft whose slots exceed a reduced periodsPerDay config', async () => {
    const staleDraftId = randomUUID();
    const staleRepo = {
      ...repo,
      getConfig: () =>
        Promise.resolve({
          id: 'cfg',
          classId: clsA,
          dayOrderCycleLength: 6,
          periodsPerDay: 6,
          periods: Array.from({ length: 6 }, (_, i) => ({
            periodNumber: i + 1,
            startTime: `0${9 + i}:00`,
            endTime: `0${9 + i}:50`,
          })),
          breaks: [],
        }),
      findTimetableById: (id: string) =>
        Promise.resolve(
          id === staleDraftId
            ? {
                departmentId: deptA,
                timetable: {
                  id: staleDraftId,
                  classId: clsA,
                  academicTerm: '2026-EVEN',
                  version: 5,
                  status: 'DRAFT' as const,
                  publishedAt: null,
                  slots: [
                    {
                      id: randomUUID(),
                      dayOrder: 2,
                      periodNumber: 7,
                      periodSpan: 1,
                      slotType: 'LIBRARY' as const,
                      courseTitle: 'Library Hour',
                      room: 'Central Library',
                      batchOrSection: null,
                      faculty: [],
                    },
                  ],
                },
              }
            : null
        ),
    };
    const staleSvc = createTimetablesService(staleRepo);
    await expect(staleSvc.publish(hodA, staleDraftId)).rejects.toThrow(ValidationError);
    await expect(staleSvc.publish(hodA, staleDraftId)).rejects.toThrow(/Day 2, P7/);
  });
});
