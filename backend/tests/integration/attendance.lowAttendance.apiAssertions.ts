import type { Express } from 'express';
import request from 'supertest';

import type { AttendanceRepository } from '../../src/modules/attendance/attendance.repository';

type LowAttendanceApiContext = {
  app: Express;
  tok: (userId: string, roles: string[]) => string;
  facultyAssignedId: string;
  facultyOtherId: string;
  hodDeptBId: string;
  studentId: string;
  classId: string;
};

export function makeLowAttendanceCandidates(
  facultyId: string,
  departmentId: string,
  studentId: string,
  classId: string
): AttendanceRepository['listLowAttendanceCandidates'] {
  return ({ facultyId: requestedFacultyId, departmentIds }) =>
    Promise.resolve(
      requestedFacultyId === facultyId || departmentIds?.includes(departmentId)
        ? [{
            studentId,
            rollNumber: 'R1',
            fullName: 'Student One',
            classId,
            classCode: 'CS-A',
            subjectTitle: 'Algorithms',
            attendedCount: 1,
            totalCount: 2,
          }]
        : []
    );
}

export async function assertLowAttendanceApiAccess({
  app,
  tok,
  facultyAssignedId,
  facultyOtherId,
  hodDeptBId,
  studentId,
  classId,
}: LowAttendanceApiContext): Promise<void> {
  const assigned = await request(app)
    .get('/api/v1/attendance/low-attendance')
    .set('Authorization', `Bearer ${tok(facultyAssignedId, ['FACULTY'])}`)
    .expect(200);
  expect(assigned.body.students).toHaveLength(1);
  expect(assigned.body.students[0]).toMatchObject({
    classId,
    subjectTitle: 'Algorithms',
    attendedCount: 1,
    totalCount: 2,
  });

  await request(app)
    .get('/api/v1/attendance/low-attendance')
    .set('Authorization', `Bearer ${tok(facultyOtherId, ['FACULTY'])}`)
    .expect(200)
    .expect(({ body }) => expect(body.students).toEqual([]));
  await request(app)
    .get('/api/v1/attendance/low-attendance')
    .set('Authorization', `Bearer ${tok(hodDeptBId, ['DEPARTMENT_ADMIN'])}`)
    .expect(200)
    .expect(({ body }) => expect(body.students).toEqual([]));
  await request(app)
    .get('/api/v1/attendance/low-attendance')
    .set('Authorization', `Bearer ${tok(studentId, ['STUDENT'])}`)
    .expect(403);
}
