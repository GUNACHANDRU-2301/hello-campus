import { type Prisma, type PrismaClient, SubstitutionStatus, TimetableStatus } from '@prisma/client';

import { ForbiddenError, ValidationError } from '../../errors/AppError';
import { hasAnyPermission } from '../../middleware/rbacMiddleware';
import { assertDepartmentScope } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import { mapAttendanceSlotRow } from './attendance.mappers';
import type { AttendanceRepository } from './attendance.repository';
import type { ActiveSlotSubstitutionRecord, SlotWithContextRecord } from './attendance.types';

export interface EvaluatedSlotAccess {
  readonly isAssignedFaculty: boolean;
  readonly facultyId: string;
  readonly canCorrect: boolean;
  readonly substitute: boolean;
  readonly substituted: boolean;
  readonly substituteFacultyName?: string;
  readonly originalFacultyName?: string;
}

/** Pure authorization evaluation shared by pre-transaction reads and locked write transactions. */
export function evaluateSubstitutionSlotAccess(params: {
  readonly actor: AuthenticatedUser;
  readonly slot: SlotWithContextRecord;
  readonly faculty: { readonly id: string } | null;
  readonly activeSub: ActiveSlotSubstitutionRecord | null;
  readonly intent: 'read' | 'write';
}): EvaluatedSlotAccess {
  const { actor, slot, faculty, activeSub, intent } = params;
  const canCorrect = hasAnyPermission(actor.permissions, ['attendance:correct']);

  if (activeSub) {
    if (faculty && activeSub.substituteFacultyId === faculty.id) {
      return {
        isAssignedFaculty: true,
        facultyId: faculty.id,
        canCorrect,
        substitute: true,
        substituted: false,
        substituteFacultyName: activeSub.substituteFacultyName,
        originalFacultyName: activeSub.originalFacultyName,
      };
    }
    if (canCorrect) {
      assertDepartmentScope(actor, slot.departmentId);
      return {
        isAssignedFaculty: false,
        facultyId: activeSub.substituteFacultyId,
        canCorrect: true,
        substitute: false,
        substituted: true,
        substituteFacultyName: activeSub.substituteFacultyName,
        originalFacultyName: activeSub.originalFacultyName,
      };
    }
    if (
      faculty &&
      (slot.facultyIds.includes(faculty.id) || activeSub.originalFacultyId === faculty.id)
    ) {
      if (intent === 'write') {
        throw new ForbiddenError(
          'Attendance for a substituted session can only be marked by the assigned substitute or HOD'
        );
      }
      return {
        isAssignedFaculty: false,
        facultyId: faculty.id,
        canCorrect: false,
        substitute: false,
        substituted: true,
        substituteFacultyName: activeSub.substituteFacultyName,
        originalFacultyName: activeSub.originalFacultyName,
      };
    }
    throw new ForbiddenError('Faculty may only mark attendance for their own timetable slots');
  }

  const isAssignedFaculty = Boolean(faculty && slot.facultyIds.includes(faculty.id));
  if (isAssignedFaculty && faculty) {
    return {
      isAssignedFaculty: true,
      facultyId: faculty.id,
      canCorrect,
      substitute: false,
      substituted: false,
    };
  }
  if (canCorrect) {
    assertDepartmentScope(actor, slot.departmentId);
    const fallbackFacultyId = slot.facultyIds[0];
    if (!fallbackFacultyId) {
      throw new ValidationError('Timetable slot has no assigned faculty profile');
    }
    return {
      isAssignedFaculty: false,
      facultyId: fallbackFacultyId,
      canCorrect: true,
      substitute: false,
      substituted: false,
    };
  }
  throw new ForbiddenError('Faculty may only mark attendance for their own timetable slots');
}

export async function resolveSubstitutionAwareSlotAccess(
  repo: AttendanceRepository,
  actor: AuthenticatedUser,
  slot: SlotWithContextRecord,
  sessionDate: Date,
  intent: 'read' | 'write'
): Promise<EvaluatedSlotAccess> {
  const [faculty, activeSub] = await Promise.all([
    repo.findFacultyProfileByUserId(actor.id),
    repo.findActiveSubstitutionForSlotOnDate
      ? repo.findActiveSubstitutionForSlotOnDate(slot.id, sessionDate)
      : Promise.resolve(null),
  ]);
  return evaluateSubstitutionSlotAccess({ actor, slot, faculty, activeSub, intent });
}

export async function listActiveSubstitutionsForFacultyOnDate(
  prisma: PrismaClient,
  facultyId: string,
  sessionDate: Date
): Promise<readonly ActiveSlotSubstitutionRecord[]> {
  const rows = await prisma.facultySubstitution.findMany({
    where: {
      date: sessionDate,
      status: SubstitutionStatus.ACTIVE,
      OR: [{ originalFacultyId: facultyId }, { substituteFacultyId: facultyId }],
    },
    select: {
      id: true,
      timetableSlotId: true,
      originalFacultyId: true,
      substituteFacultyId: true,
      originalFaculty: { select: { user: { select: { fullName: true } } } },
      substituteFaculty: { select: { user: { select: { fullName: true } } } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    timetableSlotId: r.timetableSlotId,
    originalFacultyId: r.originalFacultyId,
    originalFacultyName: r.originalFaculty.user.fullName,
    substituteFacultyId: r.substituteFacultyId,
    substituteFacultyName: r.substituteFaculty.user.fullName,
  }));
}

export async function listSubstitutePublishedSlotsForFacultyOnDate(
  prisma: PrismaClient,
  facultyId: string,
  sessionDate: Date
): Promise<readonly SlotWithContextRecord[]> {
  const rows = await prisma.facultySubstitution.findMany({
    where: {
      date: sessionDate,
      status: SubstitutionStatus.ACTIVE,
      substituteFacultyId: facultyId,
      timetableSlot: {
        slotType: { not: 'FREE' },
        timetable: { status: TimetableStatus.PUBLISHED },
      },
    },
    include: {
      timetableSlot: {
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
      },
    },
  });
  return rows.map((r) => mapAttendanceSlotRow(r.timetableSlot));
}

export async function findActiveSubstitutionForSlotOnDate(
  db: PrismaClient | Prisma.TransactionClient,
  slotId: string,
  sessionDate: Date
): Promise<ActiveSlotSubstitutionRecord | null> {
  const row = await db.facultySubstitution.findFirst({
    where: {
      timetableSlotId: slotId,
      date: sessionDate,
      status: SubstitutionStatus.ACTIVE,
    },
    select: {
      id: true,
      timetableSlotId: true,
      originalFacultyId: true,
      substituteFacultyId: true,
      originalFaculty: { select: { user: { select: { fullName: true } } } },
      substituteFaculty: { select: { user: { select: { fullName: true } } } },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    timetableSlotId: row.timetableSlotId,
    originalFacultyId: row.originalFacultyId,
    originalFacultyName: row.originalFaculty.user.fullName,
    substituteFacultyId: row.substituteFacultyId,
    substituteFacultyName: row.substituteFaculty.user.fullName,
  };
}
