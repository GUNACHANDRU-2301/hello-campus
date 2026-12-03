import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import type { AttendanceRepository } from '../../src/modules/attendance/attendance.repository';
import type { AuthRepository } from '../../src/modules/auth/auth.repository';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import { TEST_ENV } from '../integration/testFixtures';

function buildAuthStub(usersMap: Map<string, UserWithPasswordRecord>): AuthRepository {
  return {
    findUserByEmail: () => Promise.resolve(null),
    findUserById: (id) => Promise.resolve(usersMap.get(id) ?? null),
    updateLastLogin: () => Promise.resolve(),
    createRefreshToken: () => Promise.reject(new Error('unused')),
    findRefreshTokenByHash: () => Promise.resolve(null),
    rotateRefreshToken: () => Promise.resolve(),
    revokeTokenById: () => Promise.resolve(),
    revokeTokenFamily: () => Promise.resolve(),
    revokeAllUserSessionsAndUpdatePassword: () => Promise.resolve(),
    revokeAllUserTokens: () => Promise.resolve(),
    recordAudit: () => Promise.resolve(),
  };
}

function userStub(
  id: string,
  roleCode: string,
  permissions: string[],
  scopeType: string,
  scopeId: string
): UserWithPasswordRecord {
  return {
    id,
    email: `${roleCode.toLowerCase()}@campus.edu`,
    fullName: roleCode,
    passwordHash: 'x',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles: [roleCode],
    permissions,
    assignments: [
      { roleCode, displayName: roleCode, scopeType, scopeId, isWebOnly: roleCode !== 'STUDENT' },
    ],
  };
}

describe('Phase B4a Attendance Authorization & Validation Boundaries API', () => {
  const deptA = randomUUID();
  const deptB = randomUUID();
  const clsA = randomUUID();
  const slotId = randomUUID();
  const studentId = randomUUID();
  const facultyAssignedId = randomUUID();
  const facultyOtherId = randomUUID();
  const hodDeptBId = randomUUID();

  const studentProfileId = randomUUID();
  const facAssignedProfileId = randomUUID();
  const facOtherProfileId = randomUUID();

  const users = new Map<string, UserWithPasswordRecord>([
    [
      studentId,
      userStub(
        studentId,
        'STUDENT',
        ['auth:self', 'calendar:read', 'timetable:read_published', 'attendance:read_own'],
        'CLASS',
        clsA
      ),
    ],
    [
      facultyAssignedId,
      userStub(
        facultyAssignedId,
        'FACULTY',
        ['auth:self', 'calendar:read', 'timetable:read_published', 'attendance:mark'],
        'CAMPUS',
        ''
      ),
    ],
    [
      facultyOtherId,
      userStub(
        facultyOtherId,
        'FACULTY',
        ['auth:self', 'calendar:read', 'timetable:read_published', 'attendance:mark'],
        'CAMPUS',
        ''
      ),
    ],
    [
      hodDeptBId,
      userStub(
        hodDeptBId,
        'DEPARTMENT_ADMIN',
        ['auth:self', 'attendance:correct'],
        'DEPARTMENT',
        deptB
      ),
    ],
  ]);

  const attendanceStub: AttendanceRepository = {
    findStudentProfileByUserId: (uid) =>
      Promise.resolve(
        uid === studentId ? { id: studentProfileId, classId: clsA, departmentId: deptA } : null
      ),
    listStudentAttendanceRecords: () => Promise.resolve([]),
    findFacultyProfileByUserId: (uid) => {
      if (uid === facultyAssignedId) return Promise.resolve({ id: facAssignedProfileId });
      if (uid === facultyOtherId) return Promise.resolve({ id: facOtherProfileId });
      return Promise.resolve(null);
    },
    listFacultyPublishedSlots: () => Promise.resolve([]),
    resolveCalendarDayForDate: () => Promise.resolve({ dayOrder: 1, isHoliday: false }),
    listSessionsForSlotsOnDate: () => Promise.resolve([]),
    findSlotWithContext: (id) =>
      Promise.resolve(
        id === slotId
          ? {
              id: slotId,
              timetableId: randomUUID(),
              timetableStatus: 'PUBLISHED',
              classId: clsA,
              classCode: 'CS-A',
              departmentId: deptA,
              dayOrder: 1,
              periodNumber: 1,
              periodSpan: 1,
              slotType: 'THEORY',
              courseCode: 'CS101',
              courseTitle: 'Algorithms',
              room: 'R101',
              facultyIds: [facAssignedProfileId],
            }
          : null
      ),
    listClassStudents: () =>
      Promise.resolve([{ studentId: studentProfileId, rollNumber: 'R1', fullName: 'Student One' }]),
    findSessionBySlotAndDate: () => Promise.resolve(null),
    saveSessionInTransaction: () => Promise.reject(new Error('not reached')),
    findClassDepartment: (id) =>
      Promise.resolve(id === clsA ? { id: clsA, departmentId: deptA } : null),
    listClassAudits: () => Promise.resolve([]),
  };

  const app = createApp({
    env: TEST_ENV,
    authRepo: buildAuthStub(users),
    attendanceRepo: attendanceStub,
  });

  const tok = (uid: string, roles: string[]) =>
    signAccessToken({ userId: uid, roles, tokenVersion: 0 }, TEST_ENV);

  it('rejects unauthenticated requests and prevents students from marking or auditing attendance', async () => {
    await request(app).get('/api/v1/attendance/me/summary').expect(401);

    const stuTok = tok(studentId, ['STUDENT']);
    await request(app)
      .get('/api/v1/attendance/me/summary')
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(200);

    await request(app)
      .get('/api/v1/attendance/today-sessions')
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(403);

    await request(app)
      .get(`/api/v1/attendance/slots/${slotId}/roster`)
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(403);

    await request(app)
      .post(`/api/v1/attendance/slots/${slotId}/submit`)
      .set('Authorization', `Bearer ${stuTok}`)
      .send({ records: [{ studentId: studentProfileId, status: 'present' }] })
      .expect(403);

    await request(app)
      .get(`/api/v1/attendance/classes/${clsA}/audit`)
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(403);
  });

  it('blocks faculty from marking or inspecting another faculty member slot', async () => {
    const otherTok = tok(facultyOtherId, ['FACULTY']);
    await request(app)
      .get(`/api/v1/attendance/slots/${slotId}/roster`)
      .set('Authorization', `Bearer ${otherTok}`)
      .expect(403);

    await request(app)
      .post(`/api/v1/attendance/slots/${slotId}/submit`)
      .set('Authorization', `Bearer ${otherTok}`)
      .send({ records: [{ studentId: studentProfileId, status: 'present' }] })
      .expect(403);
  });

  it('blocks HOD from another department from viewing audits or overriding another department slot', async () => {
    const hodBTok = tok(hodDeptBId, ['DEPARTMENT_ADMIN']);
    await request(app)
      .get(`/api/v1/attendance/classes/${clsA}/audit`)
      .set('Authorization', `Bearer ${hodBTok}`)
      .expect(403);

    await request(app)
      .post(`/api/v1/attendance/slots/${slotId}/submit`)
      .set('Authorization', `Bearer ${hodBTok}`)
      .send({
        reason: 'Cross-dept test',
        records: [{ studentId: studentProfileId, status: 'absent' }],
      })
      .expect(403);
  });

  it('validates payloads strictly (400 on invalid UUID, date format, empty or foreign student records)', async () => {
    const facTok = tok(facultyAssignedId, ['FACULTY']);
    await request(app)
      .post('/api/v1/attendance/slots/not-a-uuid/submit')
      .set('Authorization', `Bearer ${facTok}`)
      .send({ records: [{ studentId: studentProfileId, status: 'present' }] })
      .expect(400);

    await request(app)
      .post(`/api/v1/attendance/slots/${slotId}/submit`)
      .set('Authorization', `Bearer ${facTok}`)
      .send({ date: '12-03-2026', records: [{ studentId: studentProfileId, status: 'present' }] })
      .expect(400);

    await request(app)
      .post(`/api/v1/attendance/slots/${slotId}/submit`)
      .set('Authorization', `Bearer ${facTok}`)
      .send({ records: [] })
      .expect(400);

    await request(app)
      .post(`/api/v1/attendance/slots/${slotId}/submit`)
      .set('Authorization', `Bearer ${facTok}`)
      .send({ records: [{ studentId: randomUUID(), status: 'present' }] })
      .expect(400);
  });
});
