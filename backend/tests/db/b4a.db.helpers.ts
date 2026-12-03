import type { PrismaClient } from '@prisma/client';
import type { Express } from 'express';
import request from 'supertest';

import { seedRbacAndSuperAdmin } from '../../prisma/seed';
import {
  B3_SAMPLE_CONFIG,
  createClass,
  createDept,
  loginToken,
  provisionAccount,
  saveDraft,
} from './b3.db.helpers';

export async function provisionB4aAttendanceScenario(
  prisma: PrismaClient,
  app: Express,
  tag: string,
  cleanupEmails: string[],
  cleanupDeptCodes: string[]
) {
  const [saEmail, hodEmail, fac1Email, fac2Email, stu1Email, stu2Email] = [
    `b4a-sa-${tag}@campus.edu`,
    `b4a-hod-${tag}@campus.edu`,
    `b4a-fac1-${tag}@campus.edu`,
    `b4a-fac2-${tag}@campus.edu`,
    `b4a-stu1-${tag}@campus.edu`,
    `b4a-stu2-${tag}@campus.edu`,
  ];
  cleanupEmails.push(saEmail, hodEmail, fac1Email, fac2Email, stu1Email, stu2Email);

  await seedRbacAndSuperAdmin(prisma, {
    email: saEmail,
    password: 'B4aSuperAdmin!Password123',
    fullName: 'B4a Super Admin',
  });
  const saTok = await loginToken(app, saEmail, 'B4aSuperAdmin!Password123');
  const deptCode = `B4D-${tag}`;
  cleanupDeptCodes.push(deptCode);
  const dept = await createDept(app, saTok, deptCode, 'Attendance Dept');
  const cls = await createClass(app, saTok, dept.id, 'A1', 'Class A1');

  await provisionAccount(app, saTok, {
    accountType: 'DEPARTMENT_ADMIN',
    departmentId: dept.id,
    email: hodEmail,
    fullName: 'HOD Attendance',
    password: 'Password123!',
  });
  const fac1 = await provisionAccount(app, saTok, {
    accountType: 'FACULTY',
    departmentIds: [dept.id],
    staffId: `F1-${tag}`,
    initials: 'F1',
    email: fac1Email,
    fullName: 'Fac One',
    password: 'Password123!',
  });
  const fac2 = await provisionAccount(app, saTok, {
    accountType: 'FACULTY',
    departmentIds: [dept.id],
    staffId: `F2-${tag}`,
    initials: 'F2',
    email: fac2Email,
    fullName: 'Fac Two',
    password: 'Password123!',
  });
  for (const [stuEmail, roll, fullName] of [
    [stu1Email, `S1-${tag}`, 'Student One'],
    [stu2Email, `S2-${tag}`, 'Student Two'],
  ] as const) {
    await provisionAccount(app, saTok, {
      accountType: 'STUDENT',
      departmentId: dept.id,
      classId: cls.id,
      rollNumber: roll,
      email: stuEmail,
      fullName,
      password: 'Password123!',
    });
  }

  const hodTok = await loginToken(app, hodEmail, 'Password123!');
  const todayStr = new Date().toISOString().slice(0, 10);
  await request(app)
    .put('/api/v1/calendar')
    .set('Authorization', `Bearer ${hodTok}`)
    .send({ date: todayStr, departmentId: dept.id, dayOrder: 1, isHoliday: false })
    .expect(200);
  await request(app)
    .put(`/api/v1/timetables/classes/${cls.id}/config`)
    .set('Authorization', `Bearer ${hodTok}`)
    .send(B3_SAMPLE_CONFIG)
    .expect(200);

  const draft = await saveDraft(app, hodTok, cls.id, [
    {
      dayOrder: 1,
      periodNumber: 1,
      periodSpan: 1,
      slotType: 'THEORY',
      courseCode: 'CS401',
      courseTitle: 'Distributed Systems',
      room: 'R101',
      facultyIds: [fac1.faculty?.id],
    },
    {
      dayOrder: 1,
      periodNumber: 2,
      periodSpan: 1,
      slotType: 'THEORY',
      courseCode: 'CS402',
      courseTitle: 'Compilers',
      room: 'R102',
      facultyIds: [fac2.faculty?.id],
    },
  ]);
  await request(app)
    .post(`/api/v1/timetables/${draft!.id}/publish`)
    .set('Authorization', `Bearer ${hodTok}`)
    .expect(200);

  return {
    cls,
    todayStr,
    hodTok,
    fac1Tok: await loginToken(app, fac1Email, 'Password123!'),
    fac2Tok: await loginToken(app, fac2Email, 'Password123!'),
    stu1Tok: await loginToken(app, stu1Email, 'Password123!'),
    stu2Tok: await loginToken(app, stu2Email, 'Password123!'),
  };
}
