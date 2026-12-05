import { randomUUID } from 'node:crypto';

import { type PrismaClient, TimetableSlotType, TimetableStatus } from '@prisma/client';
import type { Express } from 'express';

import { seedRbacAndSuperAdmin } from '../../prisma/seed';
import { hashPassword } from '../../src/lib/crypto';
import { signAccessToken } from '../../src/lib/jwt';
import { B3_SAMPLE_CONFIG, buildB3TestEnv } from './b3.db.helpers';

/** Provisions an isolated attendance/content/announcements Neon test scenario using batched creates. */
export async function provisionB4aAttendanceScenario(
  prisma: PrismaClient,
  _app: Express,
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
  const deptCode = `B4D-${tag}`;
  cleanupDeptCodes.push(deptCode);

  await seedRbacAndSuperAdmin(prisma);
  const [roles, saHash, userHash] = await Promise.all([
    prisma.role.findMany({
      where: { code: { in: ['SUPER_ADMIN', 'DEPARTMENT_ADMIN', 'FACULTY', 'STUDENT'] } },
      select: { id: true, code: true },
    }),
    hashPassword('B4aSuperAdmin!Password123'),
    hashPassword('Password123!'),
  ]);
  const roleMap = new Map(roles.map((r) => [r.code, r.id]));

  const [saUserId, hodUserId, fac1UserId, fac2UserId, stu1UserId, stu2UserId] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ];
  const [deptId, clsId, fac1ProfId, fac2ProfId, ttId, slot1Id, slot2Id] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ];
  const todayStr = new Date().toISOString().slice(0, 10);

  await Promise.all([
    prisma.department.create({ data: { id: deptId, code: deptCode, name: 'Attendance Dept' } }),
    prisma.user.createMany({
      data: [
        {
          id: saUserId,
          email: saEmail,
          fullName: 'B4a Super Admin',
          passwordHash: saHash,
          isActive: true,
        },
        {
          id: hodUserId,
          email: hodEmail,
          fullName: 'HOD Attendance',
          passwordHash: userHash,
          isActive: true,
        },
        {
          id: fac1UserId,
          email: fac1Email,
          fullName: 'Fac One',
          passwordHash: userHash,
          isActive: true,
        },
        {
          id: fac2UserId,
          email: fac2Email,
          fullName: 'Fac Two',
          passwordHash: userHash,
          isActive: true,
        },
        {
          id: stu1UserId,
          email: stu1Email,
          fullName: 'Student One',
          passwordHash: userHash,
          isActive: true,
        },
        {
          id: stu2UserId,
          email: stu2Email,
          fullName: 'Student Two',
          passwordHash: userHash,
          isActive: true,
        },
      ],
    }),
  ]);

  await Promise.all([
    prisma.classSection.create({
      data: {
        id: clsId,
        departmentId: deptId,
        code: 'A1',
        name: 'Class A1',
        academicBatch: '2026',
        semester: 1,
      },
    }),
    prisma.userRoleAssignment.createMany({
      data: [
        { userId: saUserId, roleId: roleMap.get('SUPER_ADMIN')!, scopeType: 'CAMPUS', scopeId: '' },
        {
          userId: hodUserId,
          roleId: roleMap.get('DEPARTMENT_ADMIN')!,
          scopeType: 'DEPARTMENT',
          scopeId: deptId,
        },
        { userId: fac1UserId, roleId: roleMap.get('FACULTY')!, scopeType: 'CAMPUS', scopeId: '' },
        { userId: fac2UserId, roleId: roleMap.get('FACULTY')!, scopeType: 'CAMPUS', scopeId: '' },
        { userId: stu1UserId, roleId: roleMap.get('STUDENT')!, scopeType: 'CLASS', scopeId: clsId },
        { userId: stu2UserId, roleId: roleMap.get('STUDENT')!, scopeType: 'CLASS', scopeId: clsId },
      ],
    }),
    prisma.facultyProfile.createMany({
      data: [
        { id: fac1ProfId, userId: fac1UserId, staffId: `F1-${tag}`, initials: 'F1' },
        { id: fac2ProfId, userId: fac2UserId, staffId: `F2-${tag}`, initials: 'F2' },
      ],
    }),
  ]);

  await Promise.all([
    prisma.facultyDepartment.createMany({
      data: [
        { facultyId: fac1ProfId, departmentId: deptId, isPrimary: true },
        { facultyId: fac2ProfId, departmentId: deptId, isPrimary: true },
      ],
    }),
    prisma.studentProfile.createMany({
      data: [
        { userId: stu1UserId, rollNumber: `S1-${tag}`, departmentId: deptId, classId: clsId },
        { userId: stu2UserId, rollNumber: `S2-${tag}`, departmentId: deptId, classId: clsId },
      ],
    }),
    prisma.academicCalendarDay.create({
      data: {
        calendarDate: new Date(`${todayStr}T00:00:00.000Z`),
        scopeKey: deptId,
        departmentId: deptId,
        dayOrder: 1,
        isHoliday: false,
        updatedByUserId: hodUserId,
      },
    }),
    prisma.timetableConfig.create({
      data: {
        classId: clsId,
        dayOrderCycleLength: B3_SAMPLE_CONFIG.dayOrderCycleLength,
        periodsPerDay: B3_SAMPLE_CONFIG.periodsPerDay,
        periodsJson: B3_SAMPLE_CONFIG.periods,
        breaksJson: B3_SAMPLE_CONFIG.breaks,
      },
    }),
    prisma.timetable.create({
      data: {
        id: ttId,
        classId: clsId,
        academicTerm: '2026-EVEN',
        version: 1,
        status: TimetableStatus.PUBLISHED,
        createdByUserId: hodUserId,
        publishedByUserId: hodUserId,
        publishedAt: new Date(),
      },
    }),
  ]);

  await prisma.timetableSlot.createMany({
    data: [
      {
        id: slot1Id,
        timetableId: ttId,
        dayOrder: 1,
        periodNumber: 1,
        periodSpan: 1,
        slotType: TimetableSlotType.THEORY,
        courseCode: 'CS401',
        courseTitle: 'Distributed Systems',
        room: 'R101',
      },
      {
        id: slot2Id,
        timetableId: ttId,
        dayOrder: 1,
        periodNumber: 2,
        periodSpan: 1,
        slotType: TimetableSlotType.THEORY,
        courseCode: 'CS402',
        courseTitle: 'Compilers',
        room: 'R102',
      },
    ],
  });
  await prisma.timetableSlotFaculty.createMany({
    data: [
      { slotId: slot1Id, facultyId: fac1ProfId },
      { slotId: slot2Id, facultyId: fac2ProfId },
    ],
  });

  const jwtEnv = buildB3TestEnv('');
  return {
    cls: { id: clsId, code: 'A1' },
    todayStr,
    hodTok: signAccessToken(
      { userId: hodUserId, tokenVersion: 0, roles: ['DEPARTMENT_ADMIN'] },
      jwtEnv
    ),
    fac1Tok: signAccessToken({ userId: fac1UserId, tokenVersion: 0, roles: ['FACULTY'] }, jwtEnv),
    fac2Tok: signAccessToken({ userId: fac2UserId, tokenVersion: 0, roles: ['FACULTY'] }, jwtEnv),
    stu1Tok: signAccessToken({ userId: stu1UserId, tokenVersion: 0, roles: ['STUDENT'] }, jwtEnv),
    stu2Tok: signAccessToken({ userId: stu2UserId, tokenVersion: 0, roles: ['STUDENT'] }, jwtEnv),
  };
}
