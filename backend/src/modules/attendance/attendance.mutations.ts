import { Prisma, type PrismaClient } from '@prisma/client';

import { ConflictError } from '../../errors/AppError';
import { notifyAttendanceMarkedTx } from '../notifications/notifications.hooks';
import type { SaveAttendanceTxInput, SlotWithContextRecord } from './attendance.types';

const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 };

/** Maps a Prisma `TimetableSlot` query row into `SlotWithContextRecord`. */
export function mapAttendanceSlotRow(row: {
  id: string;
  timetableId: string;
  dayOrder: number;
  periodNumber: number;
  periodSpan: number;
  slotType: 'THEORY' | 'PRACTICAL' | 'PROJECT' | 'LIBRARY' | 'FREE';
  courseCode: string;
  courseTitle: string;
  room: string;
  timetable: {
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    classId: string;
    classSection: { code: string; departmentId: string };
  };
  facultyLinks: readonly { facultyId: string }[];
}): SlotWithContextRecord {
  return {
    id: row.id,
    timetableId: row.timetableId,
    timetableStatus: row.timetable.status,
    classId: row.timetable.classId,
    classCode: row.timetable.classSection.code,
    departmentId: row.timetable.classSection.departmentId,
    dayOrder: row.dayOrder,
    periodNumber: row.periodNumber,
    periodSpan: row.periodSpan,
    slotType: row.slotType,
    courseCode: row.courseCode,
    courseTitle: row.courseTitle,
    room: row.room,
    facultyIds: row.facultyLinks.map((link) => link.facultyId),
  };
}

/** Saves or updates session, bulk student records, and audit row inside a single DB transaction. */
export async function saveAttendanceSessionInTransaction(
  prisma: PrismaClient,
  input: SaveAttendanceTxInput
): Promise<{
  readonly sessionId: string;
  readonly submittedAtIso: string;
  readonly editableUntilIso: string;
  readonly recordCount: number;
}> {
  try {
    return await prisma.$transaction(async (tx) => {
      const existing =
        input.existingSessionId !== null
          ? await tx.attendanceSession.findUnique({
              where: { id: input.existingSessionId },
              select: { id: true, editableUntil: true },
            })
          : null;

      const session = existing
        ? await tx.attendanceSession.update({
            where: { id: existing.id },
            data: {
              submittedAt: input.submittedAt,
              courseCode: input.courseCode,
              courseTitle: input.courseTitle,
            },
            select: { id: true, submittedAt: true, editableUntil: true },
          })
        : await tx.attendanceSession.create({
            data: {
              timetableSlotId: input.slotId,
              classId: input.classId,
              facultyId: input.facultyId,
              sessionDate: input.sessionDate,
              dayOrder: input.dayOrder,
              periodNumber: input.periodNumber,
              periodSpan: input.periodSpan,
              courseCode: input.courseCode,
              courseTitle: input.courseTitle,
              editableUntil: input.editableUntil,
              submittedAt: input.submittedAt,
            },
            select: { id: true, submittedAt: true, editableUntil: true },
          });

      for (const entry of input.records) {
        await tx.attendanceRecord.upsert({
          where: { sessionId_studentId: { sessionId: session.id, studentId: entry.studentId } },
          create: {
            sessionId: session.id,
            studentId: entry.studentId,
            status: entry.status,
            markedByUserId: input.actorUserId,
          },
          update: {
            status: entry.status,
            markedByUserId: input.actorUserId,
          },
        });
      }

      await tx.attendanceAuditLog.create({
        data: {
          sessionId: session.id,
          classId: input.classId,
          actorUserId: input.actorUserId,
          action: input.action,
          summary: input.summary,
          metadata: input.metadata,
        },
      });

      await notifyAttendanceMarkedTx(tx, {
        sessionId: session.id,
        courseCode: input.courseCode,
        sessionDate: input.sessionDate,
        submittedAt: input.submittedAt,
        action: input.action,
        actorUserId: input.actorUserId,
        records: input.records,
      });

      return {
        sessionId: session.id,
        submittedAtIso: session.submittedAt.toISOString(),
        editableUntilIso: session.editableUntil.toISOString(),
        recordCount: input.records.length,
      };
    }, TX_OPTIONS);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictError('Duplicate attendance session detected for slot and date');
    }
    throw err;
  }
}
