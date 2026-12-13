import type { PrismaClient } from '@prisma/client';

import type { LowAttendanceCandidate } from './attendance.types';

export async function listLowAttendanceCandidates(
  prisma: PrismaClient,
  scope: { readonly facultyId?: string; readonly departmentIds?: readonly string[] }
): Promise<readonly LowAttendanceCandidate[]> {
  if (!scope.facultyId && !scope.departmentIds?.length) return [];
  const slots = await prisma.timetableSlot.findMany({
    where: {
      slotType: { not: 'FREE' },
      timetable: {
        status: 'PUBLISHED',
        ...(scope.departmentIds
          ? { classSection: { departmentId: { in: [...scope.departmentIds] } } }
          : {}),
      },
      ...(scope.facultyId ? { facultyLinks: { some: { facultyId: scope.facultyId } } } : {}),
    },
    select: {
      id: true,
      courseTitle: true,
      timetable: {
        select: {
          classId: true,
          classSection: {
            select: {
              code: true,
              students: {
                select: { id: true, rollNumber: true, user: { select: { fullName: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (slots.length === 0) return [];
  const records = await prisma.attendanceRecord.findMany({
    where: { session: { timetableSlotId: { in: slots.map((slot) => slot.id) } } },
    select: {
      studentId: true,
      status: true,
      session: { select: { timetableSlotId: true } },
    },
  });
  const grouped = new Map<string, typeof slots>();
  for (const slot of slots) {
    const key = `${slot.timetable.classId}\u0000${slot.courseTitle.trim().toLowerCase()}`;
    grouped.set(key, [...(grouped.get(key) ?? []), slot]);
  }
  return [...grouped.values()].flatMap((subjectSlots) => {
    const slotIds = new Set(subjectSlots.map((slot) => slot.id));
    const exemplar = subjectSlots[0]!;
    return exemplar.timetable.classSection.students.map((student) => {
      const studentRecords = records.filter(
        (record) => record.studentId === student.id && slotIds.has(record.session.timetableSlotId)
      );
      return {
        studentId: student.id,
        rollNumber: student.rollNumber,
        fullName: student.user.fullName,
        classId: exemplar.timetable.classId,
        classCode: exemplar.timetable.classSection.code,
        subjectTitle: exemplar.courseTitle,
        attendedCount: studentRecords.filter((record) => record.status !== 'ABSENT').length,
        totalCount: studentRecords.length,
      };
    });
  });
}
