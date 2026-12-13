import { ConflictError, NotFoundError, ValidationError } from '../../src/errors/AppError';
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
});
