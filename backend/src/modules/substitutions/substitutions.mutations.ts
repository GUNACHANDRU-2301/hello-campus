import { Prisma, type PrismaClient } from '@prisma/client';

import { ConflictError, ForbiddenError, NotFoundError } from '../../errors/AppError';
import {
  acquireSortedAdvisoryXactLocks,
  facultyDateLockKey,
  slotDateLockKey,
} from '../../lib/pgAdvisoryLock';
import {
  assertCanManageClassSubstitution,
  validateSubstitutionRequest,
} from './substitutions.helpers';
import {
  mapRawSubstitution,
  type RawSubstitutionRow,
  SUBSTITUTION_INCLUDE,
} from './substitutions.mappers';
import { recordSubstitutionAuditAndNotifyTx } from './substitutions.notifications';
import {
  findFacultyConflictWindowsOnDateQuery,
  findSlotWithContextQuery,
  findSubstituteCandidateQuery,
  hasAttendanceSessionForSlotOnDateQuery,
  resolveCalendarDayForDateQuery,
} from './substitutions.queries';
import type {
  CancelSubstitutionTxInput,
  CreateSubstitutionTxInput,
  SubstitutionRecord,
} from './substitutions.types';

const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 };

async function assertActorActiveInTx(
  tx: Prisma.TransactionClient,
  actorUserId: string
): Promise<void> {
  const actorRow = await tx.user.findUnique({
    where: { id: actorUserId },
    select: { isActive: true },
  });
  if (!actorRow?.isActive) {
    throw new ForbiddenError('Actor account is missing or inactive');
  }
}

async function persistSubstitutionRowTx(
  tx: Prisma.TransactionClient,
  input: CreateSubstitutionTxInput,
  originalFacultyId: string,
  existingSub: { readonly id: string; readonly status: 'ACTIVE' | 'CANCELLED' } | null
): Promise<RawSubstitutionRow> {
  if (!existingSub) {
    return tx.facultySubstitution.create({
      data: {
        timetableSlotId: input.timetableSlotId,
        date: input.sessionDate,
        originalFacultyId,
        substituteFacultyId: input.substituteFacultyId,
        reason: input.reason,
        createdBy: input.actorUserId,
        status: 'ACTIVE',
      },
      include: SUBSTITUTION_INCLUDE,
    });
  }

  const reactivated = await tx.facultySubstitution.updateMany({
    where: { id: existingSub.id, status: 'CANCELLED' },
    data: {
      originalFacultyId,
      substituteFacultyId: input.substituteFacultyId,
      reason: input.reason,
      createdBy: input.actorUserId,
      cancelledBy: null,
      cancelledAt: null,
      status: 'ACTIVE',
    },
  });
  if (reactivated.count !== 1) {
    throw new ConflictError(
      `An active substitution already exists for this slot on ${input.dateStr}`
    );
  }
  return tx.facultySubstitution.findUniqueOrThrow({
    where: { id: existingSub.id },
    include: SUBSTITUTION_INCLUDE,
  });
}

export async function createSubstitutionTx(
  prisma: PrismaClient,
  input: CreateSubstitutionTxInput
): Promise<SubstitutionRecord> {
  try {
    return await prisma.$transaction(async (tx) => {
      await acquireSortedAdvisoryXactLocks(tx, [
        slotDateLockKey(input.timetableSlotId, input.dateStr),
        facultyDateLockKey(input.substituteFacultyId, input.dateStr),
      ]);
      await assertActorActiveInTx(tx, input.actorUserId);

      const slot = await findSlotWithContextQuery(tx, input.timetableSlotId);
      if (!slot) throw new NotFoundError('Timetable slot not found');
      assertCanManageClassSubstitution(input.actor, slot.departmentId);

      const [
        calendarDay,
        substituteFaculty,
        hasExistingAttendanceSession,
        existingSub,
        conflictWindows,
      ] = await Promise.all([
        resolveCalendarDayForDateQuery(tx, input.sessionDate, slot.departmentId),
        findSubstituteCandidateQuery(tx, input.substituteFacultyId),
        hasAttendanceSessionForSlotOnDateQuery(tx, slot.id, input.sessionDate),
        tx.facultySubstitution.findUnique({
          where: { timetableSlotId_date: { timetableSlotId: slot.id, date: input.sessionDate } },
          select: { id: true, status: true },
        }),
        findFacultyConflictWindowsOnDateQuery(
          tx,
          input.substituteFacultyId,
          slot.dayOrder,
          input.sessionDate
        ),
      ]);

      const { originalFacultyId } = validateSubstitutionRequest({
        slot,
        dateStr: input.dateStr,
        calendarDay,
        substituteFaculty,
        hasExistingAttendanceSession,
        existingStatusForSlotDate: existingSub?.status ?? null,
        conflictWindows,
      });

      const saved = await persistSubstitutionRowTx(tx, input, originalFacultyId, existingSub);

      await recordSubstitutionAuditAndNotifyTx(tx, {
        substitutionId: saved.id,
        action: 'CREATED',
        auditAction: 'SUBSTITUTION_CREATED',
        summary: `Assigned substitute ${saved.substituteFaculty.initials} for ${input.classCode} ${input.periodLabel} on ${input.dateStr}`,
        metadata: {
          date: input.dateStr,
          timetableSlotId: input.timetableSlotId,
          originalFacultyId,
          substituteFacultyId: input.substituteFacultyId,
          reactivated: existingSub?.status === 'CANCELLED',
        },
        classId: slot.classId,
        classCode: input.classCode,
        dateStr: input.dateStr,
        periodLabel: input.periodLabel,
        courseTitle: input.courseTitle,
        originalFacultyUserId: saved.originalFaculty.userId,
        substituteFacultyUserId: saved.substituteFaculty.userId,
        substituteFacultyName: saved.substituteFaculty.user.fullName,
        actorUserId: input.actorUserId,
      });

      return mapRawSubstitution(saved);
    }, TX_OPTIONS);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictError(
        `An active substitution already exists for this slot on ${input.dateStr}`
      );
    }
    throw err;
  }
}

export async function cancelSubstitutionTx(
  prisma: PrismaClient,
  opts: CancelSubstitutionTxInput
): Promise<SubstitutionRecord> {
  return prisma.$transaction(async (tx) => {
    await acquireSortedAdvisoryXactLocks(tx, [
      slotDateLockKey(opts.timetableSlotId, opts.dateStr),
      facultyDateLockKey(opts.originalFacultyId, opts.dateStr),
      facultyDateLockKey(opts.substituteFacultyId, opts.dateStr),
    ]);
    await assertActorActiveInTx(tx, opts.actorUserId);

    const existing = await tx.facultySubstitution.findUnique({
      where: { id: opts.substitutionId },
      include: SUBSTITUTION_INCLUDE,
    });
    if (!existing) throw new NotFoundError('Substitution not found');
    assertCanManageClassSubstitution(
      opts.actor,
      existing.timetableSlot.timetable.classSection.departmentId
    );
    if (existing.status === 'CANCELLED') {
      throw new ConflictError('Substitution has already been cancelled');
    }

    const hasAttendance = await hasAttendanceSessionForSlotOnDateQuery(
      tx,
      existing.timetableSlotId,
      existing.date
    );
    if (hasAttendance) {
      throw new ConflictError(
        `Attendance has already been recorded for this class on ${opts.dateStr}; substitution cannot be cancelled. Use attendance correction instead.`
      );
    }

    const cancelled = await tx.facultySubstitution.updateMany({
      where: { id: existing.id, status: 'ACTIVE' },
      data: {
        status: 'CANCELLED',
        cancelledBy: opts.actorUserId,
        cancelledAt: opts.cancelledAt,
      },
    });
    if (cancelled.count !== 1) {
      throw new ConflictError('Substitution has already been cancelled');
    }

    const updated = await tx.facultySubstitution.findUniqueOrThrow({
      where: { id: existing.id },
      include: SUBSTITUTION_INCLUDE,
    });

    await recordSubstitutionAuditAndNotifyTx(tx, {
      substitutionId: updated.id,
      action: 'CANCELLED',
      auditAction: 'SUBSTITUTION_CANCELLED',
      summary: `Cancelled substitute ${updated.substituteFaculty.initials} for ${opts.classCode} ${opts.periodLabel} on ${opts.dateStr}`,
      metadata: { date: opts.dateStr, substitutionId: updated.id },
      classId: opts.classId,
      classCode: opts.classCode,
      dateStr: opts.dateStr,
      periodLabel: opts.periodLabel,
      courseTitle: opts.courseTitle,
      originalFacultyUserId: updated.originalFaculty.userId,
      substituteFacultyUserId: updated.substituteFaculty.userId,
      substituteFacultyName: updated.substituteFaculty.user.fullName,
      actorUserId: opts.actorUserId,
    });

    return mapRawSubstitution(updated);
  }, TX_OPTIONS);
}
