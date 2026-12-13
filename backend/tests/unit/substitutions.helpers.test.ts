import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../src/errors/AppError';
import { evaluateSubstitutionSlotAccess } from '../../src/modules/attendance/attendance.substitutions';
import type { AuthenticatedUser } from '../../src/modules/auth/auth.types';
import { validateSubstitutionRequest } from '../../src/modules/substitutions/substitutions.helpers';
import type {
  FacultyConflictWindow,
  SubstituteFacultyCandidate,
  SubstitutionSlotContext,
} from '../../src/modules/substitutions/substitutions.types';
import {
  applyFacultySubstitutionsToSlots,
  applyStudentSubstitutionsToTimetable,
} from '../../src/modules/timetables/timetables.substitutions';

const BASE_SLOT: SubstitutionSlotContext = {
  id: 'slot-1',
  timetableId: 'tt-1',
  timetableStatus: 'PUBLISHED',
  classId: 'cls-1',
  classCode: 'CS-A',
  departmentId: 'dept-1',
  dayOrder: 2,
  periodNumber: 2,
  periodSpan: 2,
  slotType: 'PRACTICAL',
  courseTitle: 'DBMS Lab',
  room: 'Lab 1',
  facultyIds: ['fac-orig'],
};

const ACTIVE_SUB_CANDIDATE: SubstituteFacultyCandidate = {
  id: 'fac-sub',
  userId: 'user-sub',
  initials: 'MS',
  fullName: 'Dr. Meera Sen',
  isActive: true,
};

describe('Substitutions Validation & Timetable Overlay Unit Tests', () => {
  it('validates active non-self faculty and detects span conflicts across timetable and substitutions', () => {
    expect(
      validateSubstitutionRequest({
        slot: BASE_SLOT,
        dateStr: '2026-12-14',
        calendarDay: { dayOrder: 2, isHoliday: false },
        substituteFaculty: ACTIVE_SUB_CANDIDATE,
        existingStatusForSlotDate: null,
        conflictWindows: [],
      })
    ).toEqual({ originalFacultyId: 'fac-orig' });

    expect(() =>
      validateSubstitutionRequest({
        slot: null,
        dateStr: '2026-12-14',
        calendarDay: null,
        substituteFaculty: ACTIVE_SUB_CANDIDATE,
        existingStatusForSlotDate: null,
        conflictWindows: [],
      })
    ).toThrow(NotFoundError);

    expect(() =>
      validateSubstitutionRequest({
        slot: BASE_SLOT,
        dateStr: '2026-12-14',
        calendarDay: { dayOrder: 2, isHoliday: true },
        substituteFaculty: ACTIVE_SUB_CANDIDATE,
        existingStatusForSlotDate: null,
        conflictWindows: [],
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateSubstitutionRequest({
        slot: BASE_SLOT,
        dateStr: '2026-12-14',
        calendarDay: null,
        substituteFaculty: { ...ACTIVE_SUB_CANDIDATE, isActive: false },
        existingStatusForSlotDate: null,
        conflictWindows: [],
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateSubstitutionRequest({
        slot: BASE_SLOT,
        dateStr: '2026-12-14',
        calendarDay: null,
        substituteFaculty: { ...ACTIVE_SUB_CANDIDATE, id: 'fac-orig' },
        existingStatusForSlotDate: null,
        conflictWindows: [],
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateSubstitutionRequest({
        slot: BASE_SLOT,
        dateStr: '2026-12-14',
        calendarDay: null,
        substituteFaculty: ACTIVE_SUB_CANDIDATE,
        existingStatusForSlotDate: 'ACTIVE',
        conflictWindows: [],
      })
    ).toThrow(ConflictError);

    // P3-P4 overlaps BASE_SLOT P2-P3 (span 2) on Day 2
    const overlapping: FacultyConflictWindow = {
      source: 'timetable',
      slotId: 'slot-other',
      classCode: 'CS-B',
      dayOrder: 2,
      periodNumber: 3,
      periodSpan: 2,
      facultyInitials: 'MS',
    };
    expect(() =>
      validateSubstitutionRequest({
        slot: BASE_SLOT,
        dateStr: '2026-12-14',
        calendarDay: null,
        substituteFaculty: ACTIVE_SUB_CANDIDATE,
        existingStatusForSlotDate: null,
        conflictWindows: [overlapping],
      })
    ).toThrow(ConflictError);
  });

  it('applies date-specific substitute overlay to student and faculty timetables without altering base', () => {
    const stuOverlay = applyStudentSubstitutionsToTimetable(
      {
        id: 'tt-1',
        classId: 'cls-1',
        academicTerm: '2026-EVEN',
        version: 1,
        status: 'PUBLISHED',
        publishedAt: null,
        slots: [
          {
            id: 'slot-1',
            dayOrder: 2,
            periodNumber: 2,
            periodSpan: 2,
            slotType: 'PRACTICAL',
            courseTitle: 'DBMS Lab',
            room: 'Lab 1',
            batchOrSection: null,
            faculty: [{ facultyId: 'fac-orig', initials: 'KR', fullName: 'Dr. K Rao' }],
          },
        ],
      },
      [
        {
          timetableSlotId: 'slot-1',
          originalFacultyName: 'Dr. K Rao',
          substituteFaculty: { facultyId: 'fac-sub', initials: 'MS', fullName: 'Dr. Meera Sen' },
        },
      ]
    );
    expect(stuOverlay?.slots[0]?.substitute).toBe(true);
    expect(stuOverlay?.slots[0]?.faculty[0]?.fullName).toBe('Dr. Meera Sen');

    const facOverlay = applyFacultySubstitutionsToSlots([], {
      substitutedOutBySlotId: new Map(),
      coveringSlots: [
        {
          slotId: 'slot-1',
          classId: 'cls-1',
          classCode: 'CS-A',
          className: 'CSE A',
          departmentCode: 'CS',
          dayOrder: 2,
          periodNumber: 2,
          periodSpan: 2,
          startTime: '10:00',
          endTime: '11:40',
          slotType: 'PRACTICAL',
          subjectTitle: 'DBMS Lab',
          courseTitle: 'DBMS Lab',
          room: 'Lab 1',
          batchOrSection: null,
          substitute: true,
          isSubstitute: true,
          substituted: false,
          isSubstituted: false,
          originalFacultyName: 'Dr. K Rao',
        },
      ],
    });
    expect(facOverlay[0]?.substitute).toBe(true);
    expect(facOverlay[0]?.originalFacultyName).toBe('Dr. K Rao');
  });

  it('rejects substitution if attendance session exists and allows reactivation after cancellation', () => {
    expect(() =>
      validateSubstitutionRequest({
        slot: BASE_SLOT,
        dateStr: '2026-12-14',
        calendarDay: { dayOrder: 2, isHoliday: false },
        substituteFaculty: ACTIVE_SUB_CANDIDATE,
        hasExistingAttendanceSession: true,
        existingStatusForSlotDate: null,
        conflictWindows: [],
      })
    ).toThrow(ConflictError);

    expect(() =>
      validateSubstitutionRequest({
        slot: BASE_SLOT,
        dateStr: '2026-12-14',
        calendarDay: { dayOrder: 2, isHoliday: false },
        substituteFaculty: ACTIVE_SUB_CANDIDATE,
        hasExistingAttendanceSession: true,
        existingStatusForSlotDate: 'CANCELLED',
        conflictWindows: [],
      })
    ).toThrow(ConflictError);

    expect(
      validateSubstitutionRequest({
        slot: BASE_SLOT,
        dateStr: '2026-12-14',
        calendarDay: { dayOrder: 2, isHoliday: false },
        substituteFaculty: ACTIVE_SUB_CANDIDATE,
        hasExistingAttendanceSession: false,
        existingStatusForSlotDate: 'CANCELLED',
        conflictWindows: [],
      })
    ).toEqual({ originalFacultyId: 'fac-orig' });
  });

  it('evaluates attendance slot ownership consistently for original, substitute, idle faculty, and HOD', () => {
    const slot = { ...BASE_SLOT, courseCode: 'DBMS' };
    const activeSub = {
      id: 'sub-1',
      timetableSlotId: slot.id,
      originalFacultyId: 'fac-orig',
      originalFacultyName: 'Dr. K Rao',
      substituteFacultyId: 'fac-sub',
      substituteFacultyName: 'Dr. Meera Sen',
    };
    const mkUser = (id: string, permissions: string[], deptId?: string): AuthenticatedUser => ({
      id,
      email: `${id}@campus.edu`,
      fullName: id,
      isActive: true,
      tokenVersion: 0,
      mustRotatePassword: false,
      roles: deptId ? ['DEPARTMENT_ADMIN'] : ['FACULTY'],
      permissions,
      assignments: deptId
        ? [
            {
              roleCode: 'DEPARTMENT_ADMIN',
              displayName: 'HOD',
              scopeType: 'DEPARTMENT',
              scopeId: deptId,
              isWebOnly: true,
            },
          ]
        : [],
    });

    expect(() =>
      evaluateSubstitutionSlotAccess({
        actor: mkUser('u-orig', ['attendance:mark']),
        slot,
        faculty: { id: 'fac-orig' },
        activeSub,
        intent: 'write',
      })
    ).toThrow(ForbiddenError);

    expect(
      evaluateSubstitutionSlotAccess({
        actor: mkUser('u-orig', ['attendance:mark']),
        slot,
        faculty: { id: 'fac-orig' },
        activeSub,
        intent: 'read',
      })
    ).toMatchObject({ isAssignedFaculty: false, substituted: true, substitute: false });

    expect(
      evaluateSubstitutionSlotAccess({
        actor: mkUser('u-sub', ['attendance:mark']),
        slot,
        faculty: { id: 'fac-sub' },
        activeSub,
        intent: 'write',
      })
    ).toMatchObject({ isAssignedFaculty: true, substitute: true, substituted: false });

    expect(() =>
      evaluateSubstitutionSlotAccess({
        actor: mkUser('u-hod-other', ['attendance:correct'], 'dept-other'),
        slot,
        faculty: null,
        activeSub,
        intent: 'write',
      })
    ).toThrow(ForbiddenError);
  });
});
