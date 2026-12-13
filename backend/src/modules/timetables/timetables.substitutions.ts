import { type PrismaClient, SubstitutionStatus, TimetableStatus } from '@prisma/client';

import { mapFacultyDerivedSlot } from './timetables.mappers';
import type {
  FacultyDerivedSlot,
  TimetableRecord,
  TimetableSlotFacultyMember,
} from './timetables.types';

export interface ClassDateSubstitutionRecord {
  readonly timetableSlotId: string;
  readonly originalFacultyName: string;
  readonly substituteFaculty: TimetableSlotFacultyMember;
}

export interface FacultyDateSubstitutionsBundle {
  readonly substitutedOutBySlotId: ReadonlyMap<string, { readonly substituteFacultyName: string }>;
  readonly coveringSlots: readonly FacultyDerivedSlot[];
}

export async function listClassSubstitutionsOnDate(
  prisma: PrismaClient,
  classId: string,
  sessionDate: Date
): Promise<readonly ClassDateSubstitutionRecord[]> {
  const rows = await prisma.facultySubstitution.findMany({
    where: {
      date: sessionDate,
      status: SubstitutionStatus.ACTIVE,
      timetableSlot: { timetable: { classId, status: TimetableStatus.PUBLISHED } },
    },
    select: {
      timetableSlotId: true,
      originalFaculty: { select: { user: { select: { fullName: true } } } },
      substituteFaculty: {
        select: { id: true, initials: true, user: { select: { fullName: true } } },
      },
    },
  });
  return rows.map((r) => ({
    timetableSlotId: r.timetableSlotId,
    originalFacultyName: r.originalFaculty.user.fullName,
    substituteFaculty: {
      facultyId: r.substituteFaculty.id,
      initials: r.substituteFaculty.initials,
      fullName: r.substituteFaculty.user.fullName,
    },
  }));
}

export async function listFacultySubstitutionsOnDate(
  prisma: PrismaClient,
  facultyId: string,
  sessionDate: Date
): Promise<FacultyDateSubstitutionsBundle> {
  const rows = await prisma.facultySubstitution.findMany({
    where: {
      date: sessionDate,
      status: SubstitutionStatus.ACTIVE,
      OR: [{ originalFacultyId: facultyId }, { substituteFacultyId: facultyId }],
      timetableSlot: { timetable: { status: TimetableStatus.PUBLISHED } },
    },
    include: {
      originalFaculty: { select: { user: { select: { fullName: true } } } },
      substituteFaculty: { select: { user: { select: { fullName: true } } } },
      timetableSlot: {
        include: {
          timetable: {
            select: {
              classSection: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  department: { select: { code: true } },
                  timetableConfig: { select: { periodsJson: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  const substitutedOutBySlotId = new Map<string, { readonly substituteFacultyName: string }>();
  const coveringSlots: FacultyDerivedSlot[] = [];

  for (const r of rows) {
    if (r.originalFacultyId === facultyId) {
      substitutedOutBySlotId.set(r.timetableSlotId, {
        substituteFacultyName: r.substituteFaculty.user.fullName,
      });
    }
    if (r.substituteFacultyId === facultyId) {
      coveringSlots.push({
        ...mapFacultyDerivedSlot(r.timetableSlot),
        substitute: true,
        isSubstitute: true,
        substituted: false,
        isSubstituted: false,
        originalFacultyName: r.originalFaculty.user.fullName,
      });
    }
  }

  return { substitutedOutBySlotId, coveringSlots };
}

export function applyStudentSubstitutionsToTimetable(
  timetable: TimetableRecord | null,
  subs: readonly ClassDateSubstitutionRecord[]
): TimetableRecord | null {
  if (!timetable || subs.length === 0) return timetable;
  const subBySlotId = new Map(subs.map((s) => [s.timetableSlotId, s]));
  return {
    ...timetable,
    slots: timetable.slots.map((slot) => {
      const sub = subBySlotId.get(slot.id);
      if (!sub) return slot;
      return {
        ...slot,
        faculty: [sub.substituteFaculty],
        substitute: true,
        isSubstitute: true,
        substituteFaculty: sub.substituteFaculty,
        originalFacultyName: sub.originalFacultyName,
      };
    }),
  };
}

export function applyFacultySubstitutionsToSlots(
  baseSlots: readonly FacultyDerivedSlot[],
  bundle: FacultyDateSubstitutionsBundle
): readonly FacultyDerivedSlot[] {
  const seenIds = new Set(baseSlots.map((s) => s.slotId));
  const annotatedBase = baseSlots.map((slot) => {
    const out = bundle.substitutedOutBySlotId.get(slot.slotId);
    if (!out) return slot;
    return {
      ...slot,
      substituted: true,
      isSubstituted: true,
      substitute: false,
      isSubstitute: false,
      substituteFacultyName: out.substituteFacultyName,
    };
  });
  const extras = bundle.coveringSlots.filter((s) => !seenIds.has(s.slotId));
  return [...annotatedBase, ...extras].sort(
    (a, b) => a.dayOrder - b.dayOrder || a.periodNumber - b.periodNumber
  );
}
