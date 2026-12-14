import { randomUUID } from 'node:crypto';

import { type PrismaClient, TimetableStatus } from '@prisma/client';

import { NotFoundError } from '../../errors/AppError';
import { acquireSortedAdvisoryXactLocks, classLifecycleLockKey } from '../../lib/pgAdvisoryLock';
import { notifyTimetablePublishedTx } from '../notifications/notifications.hooks';
import { mapTimetableRow, timetableInclude } from './timetables.mappers';
import type { SaveDraftInput } from './timetables.schema';
import type { TimetableRecord } from './timetables.types';

const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 };

/** Saves/updates the active DRAFT timetable for `(classId, academicTerm)` with audit log. */
export async function saveTimetableDraftTx(
  prisma: PrismaClient,
  classId: string,
  actorUserId: string,
  input: SaveDraftInput
): Promise<TimetableRecord> {
  const saved = await prisma.$transaction(async (tx) => {
    await acquireSortedAdvisoryXactLocks(tx, [classLifecycleLockKey(classId)]);
    const cls = await tx.classSection.findUnique({ where: { id: classId }, select: { id: true } });
    if (!cls) throw new NotFoundError('Class not found');

    let draft = await tx.timetable.findFirst({
      where: { classId, academicTerm: input.academicTerm, status: TimetableStatus.DRAFT },
    });
    if (!draft) {
      const latest = await tx.timetable.findFirst({
        where: { classId, academicTerm: input.academicTerm },
        orderBy: { version: 'desc' },
      });
      draft = await tx.timetable.create({
        data: {
          classId,
          academicTerm: input.academicTerm,
          version: (latest?.version ?? 0) + 1,
          status: TimetableStatus.DRAFT,
          createdByUserId: actorUserId,
        },
      });
    } else {
      await tx.timetableSlot.deleteMany({ where: { timetableId: draft.id } });
    }

    const slotRows = input.slots.map((slot) => ({
      id: randomUUID(),
      timetableId: draft.id,
      dayOrder: slot.dayOrder,
      periodNumber: slot.periodNumber,
      periodSpan: slot.periodSpan,
      slotType: slot.slotType,
      courseCode: '',
      courseTitle: slot.courseTitle,
      room: slot.room,
      batchOrSection: slot.batchOrSection ?? null,
    }));
    const facultyLinkRows = input.slots.flatMap((slot, idx) =>
      [...new Set(slot.facultyIds)].map((facultyId) => ({ slotId: slotRows[idx]!.id, facultyId }))
    );

    if (slotRows.length > 0) {
      await tx.timetableSlot.createMany({ data: slotRows });
    }
    await Promise.all([
      facultyLinkRows.length > 0
        ? tx.timetableSlotFaculty.createMany({ data: facultyLinkRows })
        : Promise.resolve(),
      tx.timetableAuditLog.create({
        data: {
          timetableId: draft.id,
          classId,
          actorUserId,
          action: 'TIMETABLE_DRAFT_SAVED',
          summary: `Saved draft v${draft.version} (${input.slots.length} slots)`,
        },
      }),
    ]);
    return tx.timetable.findUniqueOrThrow({ where: { id: draft.id }, include: timetableInclude });
  }, TX_OPTIONS);

  return mapTimetableRow(saved);
}

/** Archives previous PUBLISHED version and promotes target DRAFT to PUBLISHED atomically. */
export async function publishTimetableTx(
  prisma: PrismaClient,
  timetableId: string,
  actorUserId: string
): Promise<TimetableRecord> {
  const published = await prisma.$transaction(async (tx) => {
    const target = await tx.timetable.findUniqueOrThrow({ where: { id: timetableId } });
    await acquireSortedAdvisoryXactLocks(tx, [classLifecycleLockKey(target.classId)]);
    await tx.timetable.updateMany({
      where: {
        classId: target.classId,
        academicTerm: target.academicTerm,
        status: TimetableStatus.PUBLISHED,
      },
      data: { status: TimetableStatus.ARCHIVED },
    });
    const [next] = await Promise.all([
      tx.timetable.update({
        where: { id: timetableId },
        data: {
          status: TimetableStatus.PUBLISHED,
          publishedByUserId: actorUserId,
          publishedAt: new Date(),
        },
        include: timetableInclude,
      }),
      tx.timetableAuditLog.create({
        data: {
          timetableId: target.id,
          classId: target.classId,
          actorUserId,
          action: 'TIMETABLE_PUBLISHED',
          summary: `Published timetable v${target.version} (${target.academicTerm})`,
        },
      }),
    ]);
    await notifyTimetablePublishedTx(tx, {
      timetableId: next.id,
      classId: next.classId,
      academicTerm: next.academicTerm,
      actorUserId,
    });
    return next;
  }, TX_OPTIONS);

  return mapTimetableRow(published);
}
