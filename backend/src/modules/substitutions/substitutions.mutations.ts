import type { PrismaClient } from '@prisma/client';

import { notifySubstitutionChangedTx } from './substitutions.notifications';
import type { CreateSubstitutionTxInput, SubstitutionRecord } from './substitutions.types';

export const SUBSTITUTION_INCLUDE = {
  timetableSlot: {
    select: {
      dayOrder: true,
      periodNumber: true,
      periodSpan: true,
      courseTitle: true,
      room: true,
      timetable: {
        select: {
          classId: true,
          classSection: { select: { code: true, departmentId: true } },
        },
      },
    },
  },
  originalFaculty: {
    select: { initials: true, userId: true, user: { select: { fullName: true } } },
  },
  substituteFaculty: {
    select: { initials: true, userId: true, user: { select: { fullName: true } } },
  },
} as const;

export type RawSubstitutionRow = {
  id: string;
  timetableSlotId: string;
  date: Date;
  originalFacultyId: string;
  substituteFacultyId: string;
  reason: string | null;
  createdBy: string | null;
  status: 'ACTIVE' | 'CANCELLED';
  cancelledAt: Date | null;
  createdAt: Date;
  timetableSlot: {
    dayOrder: number;
    periodNumber: number;
    periodSpan: number;
    courseTitle: string;
    room: string;
    timetable: {
      classId: string;
      classSection: { code: string; departmentId: string };
    };
  };
  originalFaculty: { initials: string; userId: string; user: { fullName: string } };
  substituteFaculty: { initials: string; userId: string; user: { fullName: string } };
};

export function mapRawSubstitution(row: RawSubstitutionRow): SubstitutionRecord {
  return {
    id: row.id,
    timetableSlotId: row.timetableSlotId,
    date: row.date.toISOString().slice(0, 10),
    classId: row.timetableSlot.timetable.classId,
    classCode: row.timetableSlot.timetable.classSection.code,
    departmentId: row.timetableSlot.timetable.classSection.departmentId,
    dayOrder: row.timetableSlot.dayOrder,
    periodNumber: row.timetableSlot.periodNumber,
    periodSpan: row.timetableSlot.periodSpan,
    courseTitle: row.timetableSlot.courseTitle,
    room: row.timetableSlot.room,
    originalFacultyId: row.originalFacultyId,
    originalFacultyInitials: row.originalFaculty.initials,
    originalFacultyName: row.originalFaculty.user.fullName,
    substituteFacultyId: row.substituteFacultyId,
    substituteFacultyInitials: row.substituteFaculty.initials,
    substituteFacultyName: row.substituteFaculty.user.fullName,
    reason: row.reason,
    createdBy: row.createdBy,
    status: row.status,
    cancelledAtIso: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    createdAtIso: row.createdAt.toISOString(),
  };
}

const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 };

export async function createSubstitutionTx(
  prisma: PrismaClient,
  input: CreateSubstitutionTxInput
): Promise<SubstitutionRecord> {
  return prisma.$transaction(async (tx) => {
    const saved = await tx.facultySubstitution.upsert({
      where: {
        timetableSlotId_date: {
          timetableSlotId: input.timetableSlotId,
          date: input.sessionDate,
        },
      },
      create: {
        timetableSlotId: input.timetableSlotId,
        date: input.sessionDate,
        originalFacultyId: input.originalFacultyId,
        substituteFacultyId: input.substituteFacultyId,
        reason: input.reason,
        createdBy: input.actorUserId,
        status: 'ACTIVE',
      },
      update: {
        originalFacultyId: input.originalFacultyId,
        substituteFacultyId: input.substituteFacultyId,
        reason: input.reason,
        createdBy: input.actorUserId,
        cancelledBy: null,
        cancelledAt: null,
        status: 'ACTIVE',
      },
      include: SUBSTITUTION_INCLUDE,
    });

    await tx.substitutionAuditLog.create({
      data: {
        substitutionId: saved.id,
        classId: input.classId,
        actorUserId: input.actorUserId,
        action: 'SUBSTITUTION_CREATED',
        summary: `Assigned substitute ${saved.substituteFaculty.initials} for ${input.classCode} ${input.periodLabel} on ${input.dateStr}`,
        metadata: {
          date: input.dateStr,
          timetableSlotId: input.timetableSlotId,
          originalFacultyId: input.originalFacultyId,
          substituteFacultyId: input.substituteFacultyId,
        },
      },
    });

    await notifySubstitutionChangedTx(tx, {
      substitutionId: saved.id,
      action: 'CREATED',
      classId: input.classId,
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
}

export async function cancelSubstitutionTx(
  prisma: PrismaClient,
  opts: {
    readonly substitutionId: string;
    readonly classId: string;
    readonly classCode: string;
    readonly dateStr: string;
    readonly periodLabel: string;
    readonly courseTitle: string;
    readonly actorUserId: string;
    readonly cancelledAt: Date;
  }
): Promise<SubstitutionRecord> {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.facultySubstitution.update({
      where: { id: opts.substitutionId },
      data: {
        status: 'CANCELLED',
        cancelledBy: opts.actorUserId,
        cancelledAt: opts.cancelledAt,
      },
      include: SUBSTITUTION_INCLUDE,
    });

    await tx.substitutionAuditLog.create({
      data: {
        substitutionId: updated.id,
        classId: opts.classId,
        actorUserId: opts.actorUserId,
        action: 'SUBSTITUTION_CANCELLED',
        summary: `Cancelled substitute ${updated.substituteFaculty.initials} for ${opts.classCode} ${opts.periodLabel} on ${opts.dateStr}`,
        metadata: { date: opts.dateStr, substitutionId: updated.id },
      },
    });

    await notifySubstitutionChangedTx(tx, {
      substitutionId: updated.id,
      action: 'CANCELLED',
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
