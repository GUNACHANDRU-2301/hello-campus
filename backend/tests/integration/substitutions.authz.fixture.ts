import { randomUUID } from 'node:crypto';

import type { AuthRepository } from '../../src/modules/auth/auth.repository';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type { SlotWithContextRecord } from '../../src/modules/attendance/attendance.types';
import type { SubstituteFacultyCandidate, SubstitutionSlotContext } from '../../src/modules/substitutions/substitutions.types';
import type { TimetableConfigRecord, TimetableRecord } from '../../src/modules/timetables/timetables.types';
import { makeAuthRepoStub } from './testFixtures';

export function buildSubstitutionsAuthzFixture() {
  const [deptA, deptB, clsA, ttId, slotAId, slotBusyId] = [
    randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(),
  ];
  const [hodAUser, hodBUser, facOrigUser, facSubUser, facBusyUser, facIdleUser, stuUser] = [
    randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(),
  ];
  const [facOrigProfId, facSubProfId, facBusyProfId, facIdleProfId, stuProfileId] = [
    randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(),
  ];

  const hodAssign = (deptId: string) => [
    { roleCode: 'DEPARTMENT_ADMIN', displayName: 'HOD', scopeType: 'DEPARTMENT', scopeId: deptId, isWebOnly: true },
  ];
  const mkUser = (id: string, roles: string[], permissions: string[], assignments: UserWithPasswordRecord['assignments'] = []): UserWithPasswordRecord => ({
    id,
    email: `${id.slice(0, 6)}@campus.edu`,
    fullName: id.slice(0, 6),
    passwordHash: 'x',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles,
    permissions,
    assignments,
  });

  const users = new Map<string, UserWithPasswordRecord>([
    [hodAUser, mkUser(hodAUser, ['DEPARTMENT_ADMIN'], ['timetable:manage', 'attendance:correct'], hodAssign(deptA))],
    [hodBUser, mkUser(hodBUser, ['DEPARTMENT_ADMIN'], ['timetable:manage', 'attendance:correct'], hodAssign(deptB))],
    [facOrigUser, mkUser(facOrigUser, ['FACULTY'], ['timetable:read_published', 'attendance:mark'])],
    [facSubUser, mkUser(facSubUser, ['FACULTY'], ['timetable:read_published', 'attendance:mark'])],
    [facBusyUser, mkUser(facBusyUser, ['FACULTY'], ['timetable:read_published', 'attendance:mark'])],
    [facIdleUser, mkUser(facIdleUser, ['FACULTY'], ['timetable:read_published', 'attendance:mark'])],
    [stuUser, mkUser(stuUser, ['STUDENT'], ['timetable:read_published', 'attendance:read_own'])],
  ]);

  const authRepo: AuthRepository = {
    ...makeAuthRepoStub(users),
    findUserById: (id) => Promise.resolve(users.get(id) ?? null),
  };

  const slotA: SubstitutionSlotContext = {
    id: slotAId, timetableId: ttId, timetableStatus: 'PUBLISHED', classId: clsA, classCode: 'CS-A',
    departmentId: deptA, dayOrder: 1, periodNumber: 1, periodSpan: 1, slotType: 'THEORY', courseTitle: 'Algorithms', room: 'R101', facultyIds: [facOrigProfId],
  };
  const slotBusy: SubstitutionSlotContext = {
    ...slotA, id: slotBusyId, classCode: 'CS-B', periodSpan: 2, facultyIds: [facBusyProfId],
  };
  const attSlotA: SlotWithContextRecord = {
    id: slotAId, timetableId: ttId, timetableStatus: 'PUBLISHED', classId: clsA, classCode: 'CS-A',
    departmentId: deptA, dayOrder: 1, periodNumber: 1, periodSpan: 1, slotType: 'THEORY', courseCode: 'ALGO', courseTitle: 'Algorithms', room: 'R101', facultyIds: [facOrigProfId],
  };

  const candidates = new Map<string, SubstituteFacultyCandidate>([
    [facOrigProfId, { id: facOrigProfId, userId: facOrigUser, initials: 'FO', fullName: 'Orig Faculty', isActive: true }],
    [facSubProfId, { id: facSubProfId, userId: facSubUser, initials: 'FS', fullName: 'Sub Faculty', isActive: true }],
    [facBusyProfId, { id: facBusyProfId, userId: facBusyUser, initials: 'FB', fullName: 'Busy Faculty', isActive: true }],
    [facIdleProfId, { id: facIdleProfId, userId: facIdleUser, initials: 'FI', fullName: 'Idle Faculty', isActive: true }],
  ]);

  const profByUser = new Map<string, string>([
    [facOrigUser, facOrigProfId], [facSubUser, facSubProfId], [facBusyUser, facBusyProfId], [facIdleUser, facIdleProfId],
  ]);

  const ttConfig: TimetableConfigRecord = {
    id: randomUUID(), classId: clsA, dayOrderCycleLength: 6, periodsPerDay: 4,
    periods: [{ periodNumber: 1, startTime: '09:00', endTime: '09:50' }], breaks: [],
  };
  const baseTimetable: TimetableRecord = {
    id: ttId, classId: clsA, academicTerm: '2026-EVEN', version: 1, status: 'PUBLISHED', publishedAt: null,
    slots: [{
      id: slotAId, dayOrder: 1, periodNumber: 1, periodSpan: 1, slotType: 'THEORY', courseTitle: 'Algorithms', room: 'R101', batchOrSection: null,
      faculty: [{ facultyId: facOrigProfId, initials: 'FO', fullName: 'Orig Faculty' }],
    }],
  };

  return {
    deptA, deptB, clsA, slotAId, slotBusyId,
    hodAUser, hodBUser, facOrigUser, facSubUser, facIdleUser, stuUser,
    facOrigProfId, facSubProfId, facBusyProfId, facIdleProfId, stuProfileId,
    authRepo, slotA, slotBusy, attSlotA, candidates, profByUser, ttConfig, baseTimetable,
  };
}
