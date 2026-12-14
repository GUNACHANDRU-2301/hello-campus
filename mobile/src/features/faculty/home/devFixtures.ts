import { CAMPUS_RULES } from '../../../config/campusRules';
import type {
  AnnouncementItemModel,
  DayOrderIndex,
  EventItemModel,
  FacultyTodayAttendanceSession,
  FacultyPendingReviewItem,
  LowAttendanceStudentItem,
  TimetableConfig,
  TimetableSlotItem,
} from '../../../repositories/types';

export const FACULTY_HOME_DEV_SAMPLE_MARKER = 'FACULTY_HOME_DEV_SAMPLE_MARKER';

export interface FacultyHomePayload {
  readonly dayOrder: DayOrderIndex;
  readonly dateIso: string;
  readonly isHoliday?: boolean;
  readonly holidayReason?: string | null;
  readonly isWorkingDay?: boolean;
  readonly periodsPerDay?: number;
  readonly dayOrderCycleLength?: number;
  readonly timetableConfig?: TimetableConfig;
  readonly currentPeriodNumber?: number | null;
  readonly classes: readonly TimetableSlotItem[];
  readonly pendingReviews: readonly FacultyPendingReviewItem[];
  readonly todaySessions: readonly FacultyTodayAttendanceSession[];
  readonly lowAttendanceStudents: readonly LowAttendanceStudentItem[];
  readonly announcements: readonly AnnouncementItemModel[];
  readonly todayEvents?: readonly EventItemModel[];
  readonly todayEventsError?: string | null;
  readonly unreadNotificationCount?: number;
}

const SAMPLE_FACULTY_CLASSES: readonly TimetableSlotItem[] = [
  {
    id: `${FACULTY_HOME_DEV_SAMPLE_MARKER}-slot-1`,
    dayOrder: 2,
    periodNumber: 2,
    startTime: CAMPUS_RULES.periodTimes[1]?.startTime ?? '09:50',
    endTime: CAMPUS_RULES.periodTimes[1]?.endTime ?? '10:40',
    courseCode: 'SUB102',
    courseTitle: 'Subject B',
    subject: 'Subject B',
    room: 'Room 102',
    batchOrSection: 'Sample Class A',
  },
  {
    id: `${FACULTY_HOME_DEV_SAMPLE_MARKER}-slot-2`,
    dayOrder: 2,
    periodNumber: 4,
    startTime: CAMPUS_RULES.periodTimes[3]?.startTime ?? '11:50',
    endTime: CAMPUS_RULES.periodTimes[3]?.endTime ?? '12:40',
    courseCode: 'SUB103',
    courseTitle: 'Subject C Lab',
    subject: 'Subject C Lab',
    room: 'Lab 1',
    batchOrSection: 'Sample Batch B',
  },
  {
    id: `${FACULTY_HOME_DEV_SAMPLE_MARKER}-slot-3`,
    dayOrder: 2,
    periodNumber: 5,
    startTime: CAMPUS_RULES.periodTimes[4]?.startTime ?? '12:40',
    endTime: CAMPUS_RULES.periodTimes[4]?.endTime ?? '13:30',
    courseCode: 'SUB104',
    courseTitle: 'Subject D',
    subject: 'Subject D',
    room: 'Room 104',
    batchOrSection: 'Sample Class C',
  },
];

/**
 * Returns clearly marked dev-only sample data ONLY when `__DEV__` is true.
 * Release builds (`__DEV__ === false`) always receive `null`.
 */
export function getDevFacultyHomeSample(): FacultyHomePayload | null {
  if (!__DEV__) {
    return null;
  }

  return {
    dayOrder: Math.min(2, CAMPUS_RULES.dayOrderCycleLength),
    dateIso: '2026-12-01T09:50:00Z',
    classes: SAMPLE_FACULTY_CLASSES.slice(0, CAMPUS_RULES.periodsPerDay),
    pendingReviews: [
      {
        assignmentId: 'sample-rev-1',
        classId: 'sample-class-a',
        classCode: 'A1',
        title: 'Sample Submission Batch 1',
        pendingCount: 18,
        totalCount: 60,
        dueAtIso: '2026-12-02T17:00:00Z',
      },
      {
        assignmentId: 'sample-rev-2',
        classId: 'sample-class-b',
        classCode: 'B1',
        title: 'Sample Submission Batch 2',
        pendingCount: 9,
        totalCount: 30,
        dueAtIso: '2026-12-04T17:00:00Z',
      },
    ],
    todaySessions: SAMPLE_FACULTY_CLASSES.map((slot, index) => ({
      sessionId: `${slot.id}::2026-12-01`,
      slotId: slot.id,
      courseCode: slot.courseCode ?? slot.courseTitle,
      courseTitle: slot.courseTitle,
      periodLabel: `Period ${slot.periodNumber}`,
      isSubmitted: index === 0,
      isEditable: true,
    })),
    lowAttendanceStudents: [
      {
        studentId: 'sample-low-1',
        rollNumber: 'SAMPLE-02',
        fullName: 'Sample Student',
        classId: 'sample-class-a',
        classCode: 'A1',
        subjectTitle: 'Subject B',
        attendedCount: 6,
        totalCount: 10,
        attendancePercent: 60,
        thresholdPercent: 75,
      },
    ],
    announcements: [
      {
        id: 'sample-f-ann-1',
        title: `Sample Faculty Notice (${FACULTY_HOME_DEV_SAMPLE_MARKER})`,
        body: 'Sample reminder banner for dev UI preview only.',
        category: 'academic',
        priority: 'high',
        publishedAtIso: '2026-12-01T08:00:00Z',
        isUnread: true,
      },
    ],
  };
}
