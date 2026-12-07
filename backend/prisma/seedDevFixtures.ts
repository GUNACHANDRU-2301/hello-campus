import { type PrismaClient, TimetableSlotType, TimetableStatus } from '@prisma/client';

export const DEV_SAMPLE_PERIODS = [
  { periodNumber: 1, startTime: '09:00', endTime: '09:50' },
  { periodNumber: 2, startTime: '09:50', endTime: '10:40' },
  { periodNumber: 3, startTime: '10:40', endTime: '11:30' },
  { periodNumber: 4, startTime: '11:50', endTime: '12:40' },
  { periodNumber: 5, startTime: '12:40', endTime: '13:30' },
  { periodNumber: 6, startTime: '13:30', endTime: '14:20' },
];

export const DEV_SAMPLE_BREAKS = [
  { afterPeriod: 3, label: 'Lunch', durationLabel: '20 min', startTime: '11:30', endTime: '11:50' },
];

export async function upsertDemoAccount(
  prisma: PrismaClient,
  opts: {
    email: string;
    fullName: string;
    roleCode: string;
    scopeType: string;
    scopeId: string;
    passwordHash: string;
    mustRotatePassword?: boolean;
  }
) {
  const mustRotatePassword = Boolean(opts.mustRotatePassword);
  const user = await prisma.user.upsert({
    where: { email: opts.email },
    update: {
      fullName: opts.fullName,
      passwordHash: opts.passwordHash,
      isActive: true,
      mustRotatePassword,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      email: opts.email,
      fullName: opts.fullName,
      passwordHash: opts.passwordHash,
      mustRotatePassword,
    },
  });
  const role = await prisma.role.findUniqueOrThrow({ where: { code: opts.roleCode } });
  await prisma.userRoleAssignment.upsert({
    where: {
      userId_roleId_scopeType_scopeId: {
        userId: user.id,
        roleId: role.id,
        scopeType: opts.scopeType,
        scopeId: opts.scopeId,
      },
    },
    update: {},
    create: {
      userId: user.id,
      roleId: role.id,
      scopeType: opts.scopeType,
      scopeId: opts.scopeId,
    },
  });
  return user;
}

/** Creates the demo PUBLISHED timetable once (preserving slots on repeat seed:dev runs). */
export async function ensureDevPublishedTimetable(
  prisma: PrismaClient,
  opts: {
    readonly classId: string;
    readonly hodUserId: string;
    readonly fac1Id: string;
    readonly fac2Id: string;
  }
) {
  const existing = await prisma.timetable.findFirst({
    where: { classId: opts.classId, academicTerm: 'DEMO-2026', status: TimetableStatus.PUBLISHED },
    include: { slots: true },
  });
  if (existing) return existing;

  return prisma.timetable.create({
    data: {
      classId: opts.classId,
      academicTerm: 'DEMO-2026',
      version: 1,
      status: TimetableStatus.PUBLISHED,
      createdByUserId: opts.hodUserId,
      publishedByUserId: opts.hodUserId,
      publishedAt: new Date(),
      slots: {
        create: [
          {
            dayOrder: 1,
            periodNumber: 1,
            periodSpan: 1,
            slotType: TimetableSlotType.THEORY,
            courseCode: 'CS101',
            courseTitle: 'Algorithms & Data Structures',
            room: 'Room 101',
            facultyLinks: { create: [{ facultyId: opts.fac1Id }] },
          },
          {
            dayOrder: 1,
            periodNumber: 2,
            periodSpan: 2,
            slotType: TimetableSlotType.PRACTICAL,
            courseCode: 'CS102L',
            courseTitle: 'Systems Lab',
            room: 'Lab 2',
            facultyLinks: { create: [{ facultyId: opts.fac2Id }] },
          },
          {
            dayOrder: 1,
            periodNumber: 4,
            periodSpan: 1,
            slotType: TimetableSlotType.FREE,
            courseCode: 'FREE',
            courseTitle: 'Free Period',
            room: '-',
          },
        ],
      },
      audits: {
        create: {
          classId: opts.classId,
          actorUserId: opts.hodUserId,
          action: 'TIMETABLE_PUBLISHED',
          summary: 'Initial sample dev timetable published',
        },
      },
    },
    include: { slots: true },
  });
}
