import type { AuthenticatedUser } from '../auth/auth.types';
import type { SlotTypeValue, TimetableStatusValue } from '../timetables/timetables.types';

export type SubstitutionStatusValue = 'ACTIVE' | 'CANCELLED';

export interface SubstitutionRecord {
  readonly id: string;
  readonly timetableSlotId: string;
  readonly date: string;
  readonly classId: string;
  readonly classCode: string;
  readonly departmentId: string;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly courseTitle: string;
  readonly room: string;
  readonly originalFacultyId: string;
  readonly originalFacultyInitials: string;
  readonly originalFacultyName: string;
  readonly substituteFacultyId: string;
  readonly substituteFacultyInitials: string;
  readonly substituteFacultyName: string;
  readonly reason: string | null;
  readonly createdBy: string | null;
  readonly status: SubstitutionStatusValue;
  readonly cancelledAtIso: string | null;
  readonly createdAtIso: string;
}

export interface SubstitutionSlotContext {
  readonly id: string;
  readonly timetableId: string;
  readonly timetableStatus: TimetableStatusValue;
  readonly classId: string;
  readonly classCode: string;
  readonly departmentId: string;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly slotType: SlotTypeValue;
  readonly courseTitle: string;
  readonly room: string;
  readonly facultyIds: readonly string[];
}

export interface SubstituteFacultyCandidate {
  readonly id: string;
  readonly userId: string;
  readonly initials: string;
  readonly fullName: string;
  readonly isActive: boolean;
}

export interface FacultyConflictWindow {
  readonly source: 'timetable' | 'substitution';
  readonly slotId: string;
  readonly classCode: string;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly facultyInitials: string;
}

export interface CreateSubstitutionTxInput {
  readonly actor: AuthenticatedUser;
  readonly timetableSlotId: string;
  readonly dateStr: string;
  readonly sessionDate: Date;
  readonly classId: string;
  readonly classCode: string;
  readonly periodLabel: string;
  readonly courseTitle: string;
  readonly originalFacultyId: string;
  readonly substituteFacultyId: string;
  readonly reason: string | null;
  readonly actorUserId: string;
}

export interface CancelSubstitutionTxInput {
  readonly actor: AuthenticatedUser;
  readonly substitutionId: string;
  readonly timetableSlotId: string;
  readonly sessionDate: Date;
  readonly originalFacultyId: string;
  readonly substituteFacultyId: string;
  readonly classId: string;
  readonly classCode: string;
  readonly dateStr: string;
  readonly periodLabel: string;
  readonly courseTitle: string;
  readonly actorUserId: string;
  readonly cancelledAt: Date;
}
