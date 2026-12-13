export type SlotTypeValue = 'THEORY' | 'PRACTICAL' | 'PROJECT' | 'LIBRARY' | 'FREE';
export type TimetableStatusValue = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface TimetablePeriodItem {
  readonly periodNumber: number;
  readonly startTime: string;
  readonly endTime: string;
}

export interface TimetableBreakItem {
  readonly afterPeriod: number;
  readonly label: string;
  readonly durationLabel: string;
  readonly startTime: string;
  readonly endTime: string;
}

export interface TimetableConfigRecord {
  readonly id: string;
  readonly classId: string;
  readonly dayOrderCycleLength: number;
  readonly periodsPerDay: number;
  readonly periods: readonly TimetablePeriodItem[];
  readonly breaks: readonly TimetableBreakItem[];
}

export interface TimetableSlotFacultyMember {
  readonly facultyId: string;
  readonly initials: string;
  readonly fullName: string;
}

export interface TimetableSlotRecord {
  readonly id: string;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly slotType: SlotTypeValue;
  readonly courseTitle: string;
  readonly room: string;
  readonly batchOrSection: string | null;
  readonly faculty: readonly TimetableSlotFacultyMember[];
  readonly substitute?: boolean;
  readonly isSubstitute?: boolean;
  readonly substituteFaculty?: TimetableSlotFacultyMember;
  readonly originalFacultyName?: string;
}

export interface TimetableRecord {
  readonly id: string;
  readonly classId: string;
  readonly academicTerm: string;
  readonly version: number;
  readonly status: TimetableStatusValue;
  readonly publishedAt: string | null;
  readonly slots: readonly TimetableSlotRecord[];
}

export interface FacultyDerivedSlot {
  readonly slotId: string;
  readonly classId: string;
  readonly classCode: string;
  readonly className: string;
  readonly departmentCode: string;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly startTime: string | null;
  readonly endTime: string | null;
  readonly slotType: SlotTypeValue;
  readonly subjectTitle: string;
  readonly courseTitle: string;
  readonly room: string;
  readonly batchOrSection: string | null;
  readonly substitute?: boolean;
  readonly isSubstitute?: boolean;
  readonly substituted?: boolean;
  readonly isSubstituted?: boolean;
  readonly substituteFacultyName?: string;
  readonly originalFacultyName?: string;
}

export interface TimetableAuditRecord {
  readonly id: string;
  readonly timetableId: string | null;
  readonly classId: string;
  readonly actorUserId: string | null;
  readonly actorName?: string | null;
  readonly action: string;
  readonly summary: string;
  readonly createdAt: string;
}

export interface TimetableVersionSummary {
  readonly id: string;
  readonly classId: string;
  readonly academicTerm: string;
  readonly version: number;
  readonly status: TimetableStatusValue;
  readonly publishedAt: string | null;
  readonly createdAt: string;
}
