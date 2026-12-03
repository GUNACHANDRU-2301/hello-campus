import type { AttendanceStatus, PrismaClient } from '@prisma/client';

/** Seeds idempotent past attendance sessions + records so demo students show realistic % metrics. */
export async function seedDevAttendanceSamples(
  prisma: PrismaClient,
  opts: {
    readonly classId: string;
    readonly cs101Slot: { id: string; periodNumber: number; periodSpan: number };
    readonly cs102Slot: { id: string; periodNumber: number; periodSpan: number };
    readonly fac1Id: string;
    readonly fac1UserId: string;
    readonly fac2Id: string;
    readonly fac2UserId: string;
    readonly stu1ProfileId: string;
    readonly stu2ProfileId: string;
  }
) {
  const now = new Date();
  const sampleDays: readonly {
    daysAgo: number;
    slot: { id: string; periodNumber: number; periodSpan: number };
    facultyId: string;
    userId: string;
    courseCode: string;
    courseTitle: string;
    stu1Status: AttendanceStatus;
    stu2Status: AttendanceStatus;
  }[] = [
    {
      daysAgo: 7,
      slot: opts.cs101Slot,
      facultyId: opts.fac1Id,
      userId: opts.fac1UserId,
      courseCode: 'CS101',
      courseTitle: 'Algorithms & Data Structures',
      stu1Status: 'PRESENT',
      stu2Status: 'PRESENT',
    },
    {
      daysAgo: 6,
      slot: opts.cs101Slot,
      facultyId: opts.fac1Id,
      userId: opts.fac1UserId,
      courseCode: 'CS101',
      courseTitle: 'Algorithms & Data Structures',
      stu1Status: 'PRESENT',
      stu2Status: 'LATE',
    },
    {
      daysAgo: 5,
      slot: opts.cs101Slot,
      facultyId: opts.fac1Id,
      userId: opts.fac1UserId,
      courseCode: 'CS101',
      courseTitle: 'Algorithms & Data Structures',
      stu1Status: 'LATE',
      stu2Status: 'ABSENT',
    },
    {
      daysAgo: 4,
      slot: opts.cs101Slot,
      facultyId: opts.fac1Id,
      userId: opts.fac1UserId,
      courseCode: 'CS101',
      courseTitle: 'Algorithms & Data Structures',
      stu1Status: 'ABSENT',
      stu2Status: 'PRESENT',
    },
    {
      daysAgo: 3,
      slot: opts.cs101Slot,
      facultyId: opts.fac1Id,
      userId: opts.fac1UserId,
      courseCode: 'CS101',
      courseTitle: 'Algorithms & Data Structures',
      stu1Status: 'ON_DUTY',
      stu2Status: 'PRESENT',
    },
    {
      daysAgo: 5,
      slot: opts.cs102Slot,
      facultyId: opts.fac2Id,
      userId: opts.fac2UserId,
      courseCode: 'CS102L',
      courseTitle: 'Systems Lab',
      stu1Status: 'PRESENT',
      stu2Status: 'PRESENT',
    },
    {
      daysAgo: 3,
      slot: opts.cs102Slot,
      facultyId: opts.fac2Id,
      userId: opts.fac2UserId,
      courseCode: 'CS102L',
      courseTitle: 'Systems Lab',
      stu1Status: 'ABSENT',
      stu2Status: 'PRESENT',
    },
    {
      daysAgo: 2,
      slot: opts.cs102Slot,
      facultyId: opts.fac2Id,
      userId: opts.fac2UserId,
      courseCode: 'CS102L',
      courseTitle: 'Systems Lab',
      stu1Status: 'PRESENT',
      stu2Status: 'ABSENT',
    },
  ];

  for (const item of sampleDays) {
    const sessionDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - item.daysAgo)
    );
    const submittedAt = new Date(sessionDate.getTime() + 10 * 3600_000);
    const editableUntil = new Date(submittedAt.getTime() + 24 * 3600_000);
    const existing = await prisma.attendanceSession.findUnique({
      where: { timetableSlotId_sessionDate: { timetableSlotId: item.slot.id, sessionDate } },
      select: { id: true },
    });
    if (existing) continue;

    await prisma.attendanceSession.create({
      data: {
        timetableSlotId: item.slot.id,
        classId: opts.classId,
        facultyId: item.facultyId,
        sessionDate,
        dayOrder: 1,
        periodNumber: item.slot.periodNumber,
        periodSpan: item.slot.periodSpan,
        courseCode: item.courseCode,
        courseTitle: item.courseTitle,
        submittedAt,
        editableUntil,
        records: {
          create: [
            { studentId: opts.stu1ProfileId, status: item.stu1Status, markedByUserId: item.userId },
            { studentId: opts.stu2ProfileId, status: item.stu2Status, markedByUserId: item.userId },
          ],
        },
        audits: {
          create: {
            classId: opts.classId,
            actorUserId: item.userId,
            action: 'ATTENDANCE_MARKED',
            summary: `Demo seed session for ${item.courseCode}`,
          },
        },
      },
    });
  }
}
