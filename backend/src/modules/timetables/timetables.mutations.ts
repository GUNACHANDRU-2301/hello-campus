import { type PrismaClient, TimetableStatus } from '@prisma/client';

import { mapTimetableRow, timetableInclude } from './timetables.mappers';
import type { SaveDraftInput } from './timetables.schema';
import type { TimetableRecord } from './timetables.types';

/** Saves/updates the active DRAFT timetable for `(classId, academicTerm)` with audit log. */
export async function saveTimetableDraftTx(
  prisma: PrismaClient,
  classId: string,
  actorUserId: string,
  input: SaveDraftInput
): Promise<TimetableRecord> {
  const saved = await prisma.$transaction(async (tx) => {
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

    for (const slot of input.slots) {
      await tx.timetableSlot.create({
        data: {
          timetableId: draft.id,
          dayOrder: slot.dayOrder,
          periodNumber: slot.periodNumber,
          periodSpan: slot.periodSpan,
          slotType: slot.slotType,
          courseCode: slot.courseCode,
          courseTitle: slot.courseTitle,
          room: slot.room,
          batchOrSection: slot.batchOrSection ?? null,
          facultyLinks: {
            create: [...new Set(slot.facultyIds)].map((facultyId) => ({ facultyId })),
          },
        },
      });
    }

    await tx.timetableAuditLog.create({
      data: {
        timetableId: draft.id,
        classId,
        actorUserId,
        action: 'TIMETABLE_DRAFT_SAVED',
        summary: `Saved draft v${draft.version} (${input.slots.length} slots)`,
      },
    });
    return tx.timetable.findUniqueOrThrow({ where: { id: draft.id }, include: timetableInclude });
  });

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
    await tx.timetable.updateMany({
      where: {
        classId: target.classId,
        academicTerm: target.academicTerm,
        status: TimetableStatus.PUBLISHED,
      },
      data: { status: TimetableStatus.ARCHIVED },
    });
    const next = await tx.timetable.update({
      where: { id: timetableId },
      data: {
        status: TimetableStatus.PUBLISHED,
        publishedByUserId: actorUserId,
        publishedAt: new Date(),
      },
      include: timetableInclude,
    });
    await tx.timetableAuditLog.create({
      data: {
        timetableId: next.id,
        classId: next.classId,
        actorUserId,
        action: 'TIMETABLE_PUBLISHED',
        summary: `Published timetable v${next.version} (${next.academicTerm})`,
      },
    });
    return next;
  });

  return mapTimetableRow(published);
}
