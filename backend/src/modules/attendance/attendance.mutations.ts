import { Prisma, type PrismaClient } from '@prisma/client';

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../errors/AppError';
import { acquireSortedAdvisoryXactLocks, slotDateLockKey } from '../../lib/pgAdvisoryLock';
import { assertDepartmentScope } from '../../middleware/scopeHelpers';
import { notifyAttendanceMarkedTx } from '../notifications/notifications.hooks';
import { resolveAttendanceSubmitAction } from './attendance.helpers';
import { mapAttendanceSlotRow } from './attendance.mappers';
import {
  evaluateSubstitutionSlotAccess,
  findActiveSubstitutionForSlotOnDate,
} from './attendance.substitutions';
import type {
  AttendanceAuditAction,
  SaveAttendanceTxInput,
  SlotWithContextRecord,
} from './attendance.types';

export { mapAttendanceSlotRow };

const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 };

async function revalidateAttendanceWriteInTx(
  tx: Prisma.TransactionClient,
  input: SaveAttendanceTxInput,
  existing: { readonly id: string; readonly facultyId: string; readonly editableUntil: Date } | null
): Promise<{
  readonly facultyId: string;
  readonly action: AttendanceAuditAction;
  readonly metadata: Record<string, string | number | boolean | null>;
}> {
  if (!input.actor) {
    return {
      facultyId: existing?.facultyId ?? input.facultyId,
      action: input.action,
      metadata: input.metadata,
    };
  }

  const slotRow = await tx.timetableSlot.findUnique({
    where: { id: input.slotId },
    include: {
      timetable: {
        select: {
          status: true,
          classId: true,
          classSection: { select: { code: true, departmentId: true } },
        },
      },
      facultyLinks: { select: { facultyId: true } },
    },
  });
  if (!slotRow) throw new NotFoundError('Timetable slot not found');
  const txSlot: SlotWithContextRecord = mapAttendanceSlotRow(slotRow);
  if (txSlot.timetableStatus !== 'PUBLISHED') {
    throw new ForbiddenError('Attendance can only be marked on published timetables');
  }
  if (txSlot.slotType === 'FREE') {
    throw new ValidationError('Attendance cannot be marked for a FREE period');
  }

  const [faculty, activeSub] = await Promise.all([
    tx.facultyProfile.findUnique({ where: { userId: input.actor.id }, select: { id: true } }),
    findActiveSubstitutionForSlotOnDate(tx, txSlot.id, input.sessionDate),
  ]);
  const access = evaluateSubstitutionSlotAccess({
    actor: input.actor,
    slot: txSlot,
    faculty,
    activeSub,
    intent: 'write',
  });
  const resolved = resolveAttendanceSubmitAction({
    existingSession: existing,
    isAssignedFaculty: access.isAssignedFaculty,
    canCorrect: access.canCorrect,
    now: input.submittedAt,
  });
  if (resolved.action === 'ATTENDANCE_HOD_CORRECTION') {
    assertDepartmentScope(input.actor, txSlot.departmentId);
  }

  return {
    facultyId: existing?.facultyId ?? access.facultyId,
    action: resolved.action,
    metadata: {
      ...input.metadata,
      afterEditWindow: !resolved.withinWindow,
    },
  };
}

/** Saves or updates session, bulk student records, and audit row inside a locked DB transaction. */
export async function saveAttendanceSessionInTransaction(
  prisma: PrismaClient,
  input: SaveAttendanceTxInput
): Promise<{
  readonly sessionId: string;
  readonly action: AttendanceAuditAction;
  readonly submittedAtIso: string;
  readonly editableUntilIso: string;
  readonly recordCount: number;
}> {
  const dateStr = input.sessionDate.toISOString().slice(0, 10);
  try {
    return await prisma.$transaction(async (tx) => {
      await acquireSortedAdvisoryXactLocks(tx, [slotDateLockKey(input.slotId, dateStr)]);

      const existing = await tx.attendanceSession.findUnique({
        where: {
          timetableSlotId_sessionDate: {
            timetableSlotId: input.slotId,
            sessionDate: input.sessionDate,
          },
        },
        select: { id: true, facultyId: true, editableUntil: true },
      });

      const resolved = await revalidateAttendanceWriteInTx(tx, input, existing);
      const effectiveSummary =
        resolved.action === input.action
          ? input.summary
          : input.summary.replace(input.action, resolved.action);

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
              facultyId: resolved.facultyId,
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
          action: resolved.action,
          summary: effectiveSummary,
          metadata: resolved.metadata,
        },
      });

      await notifyAttendanceMarkedTx(tx, {
        sessionId: session.id,
        courseCode: input.courseCode,
        sessionDate: input.sessionDate,
        submittedAt: input.submittedAt,
        action: resolved.action,
        actorUserId: input.actorUserId,
        records: input.records,
      });

      return {
        sessionId: session.id,
        action: resolved.action,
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
