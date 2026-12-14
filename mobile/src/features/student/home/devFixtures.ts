import { CAMPUS_RULES } from '../../../config/campusRules';
import type {
  AnnouncementItemModel,
  AssignmentItem,
  DayOrderIndex,
  EventItemModel,
  StudentAttendanceOverview,
  TimetableConfig,
  TimetableSlotItem,
} from '../../../repositories/types';

export const STUDENT_HOME_DEV_SAMPLE_MARKER = 'STUDENT_HOME_DEV_SAMPLE_MARKER';

export interface StudentHomePayload {
  readonly dayOrder: DayOrderIndex;
  readonly dateIso: string;
  readonly isHoliday?: boolean;
  readonly holidayReason?: string | null;
  readonly isWorkingDay?: boolean;
  readonly dayOrderCycleLength?: number;
  readonly periodsPerDay?: number;
  readonly timetableConfig?: TimetableConfig;
  readonly slots: readonly TimetableSlotItem[];
  readonly attendance: StudentAttendanceOverview;
  readonly assignments: readonly AssignmentItem[];
  readonly announcements: readonly AnnouncementItemModel[];
  readonly todayEvents?: readonly EventItemModel[];
  readonly todayEventsError?: string | null;
  readonly unreadNotificationCount?: number;
}

const SAMPLE_SLOTS: readonly TimetableSlotItem[] = [
  {
    id: `${STUDENT_HOME_DEV_SAMPLE_MARKER}-slot-1`,
    dayOrder: 2,
    periodNumber: 1,
    startTime: CAMPUS_RULES.periodTimes[0]?.startTime ?? '09:00',
    endTime: CAMPUS_RULES.periodTimes[0]?.endTime ?? '09:50',
    courseCode: 'SUB101',
    courseTitle: 'Subject A',
    subject: 'Subject A',
    room: 'Room 101',
    facultyInitials: ['F1'],
    instructorName: 'Faculty 1',
    slotType: 'theory',
  },
  {
    id: `${STUDENT_HOME_DEV_SAMPLE_MARKER}-slot-2`,
    dayOrder: 2,
    periodNumber: 2,
    startTime: CAMPUS_RULES.periodTimes[1]?.startTime ?? '09:50',
    endTime: CAMPUS_RULES.periodTimes[1]?.endTime ?? '10:40',
    courseCode: 'SUB102',
    courseTitle: 'Subject B',
    subject: 'Subject B',
    room: 'Room 102',
    facultyInitials: ['F2'],
    instructorName: 'Faculty 2',
    slotType: 'theory',
  },
  {
    id: `${STUDENT_HOME_DEV_SAMPLE_MARKER}-slot-3`,
    dayOrder: 2,
    periodNumber: 3,
    startTime: CAMPUS_RULES.periodTimes[2]?.startTime ?? '10:40',
    endTime: CAMPUS_RULES.periodTimes[2]?.endTime ?? '11:30',
    courseCode: 'SUB103',
    courseTitle: 'Subject C Lab',
    subject: 'Subject C Lab',
    room: 'Lab 1',
    facultyInitials: ['F3'],
    instructorName: 'Faculty 3',
    slotType: 'practical',
  },
  {
    id: `${STUDENT_HOME_DEV_SAMPLE_MARKER}-slot-4`,
    dayOrder: 2,
    periodNumber: 4,
    startTime: CAMPUS_RULES.periodTimes[3]?.startTime ?? '11:50',
    endTime: CAMPUS_RULES.periodTimes[3]?.endTime ?? '12:40',
    courseCode: 'SUB104',
    courseTitle: 'Subject D',
    subject: 'Subject D',
    room: 'Room 104',
    facultyInitials: ['F4'],
    instructorName: 'Faculty 4',
    slotType: 'theory',
  },
];

/**
 * Returns clearly marked dev-only sample data ONLY when `__DEV__` is true.
 * Release builds (`__DEV__ === false`) always receive `null`.
 */
export function getDevStudentHomeSample(): StudentHomePayload | null {
  if (!__DEV__) {
    return null;
  }

  return {
    dayOrder: Math.min(2, CAMPUS_RULES.dayOrderCycleLength),
    dateIso: '2026-11-30T09:55:00Z',
    slots: SAMPLE_SLOTS.slice(0, CAMPUS_RULES.periodsPerDay),
    attendance: {
      overallPercentage: 73,
      totalAttended: 44,
      totalConducted: 60,
      subjects: [
        {
          courseCode: 'SUB102',
          courseTitle: 'Subject B',
          attendedClasses: 14,
          totalClasses: 20,
          percentage: 70,
        },
        {
          courseCode: 'SUB103',
          courseTitle: 'Subject C Lab',
          attendedClasses: 16,
          totalClasses: 20,
          percentage: 80,
        },
      ],
    },
    assignments: [
      {
        id: 'sample-asg-1',
        courseCode: 'SUB102',
        courseTitle: 'Subject B',
        title: 'Sample Assignment 1',
        description: 'Sample assignment description for UI preview only.',
        dueAtIso: '2026-12-02T17:00:00Z',
        status: 'pending',
      },
      {
        id: 'sample-asg-2',
        courseCode: 'SUB101',
        courseTitle: 'Subject A',
        title: 'Sample Assignment 2',
        description: 'Sample problem set upload for UI preview only.',
        dueAtIso: '2026-12-04T17:00:00Z',
        status: 'pending',
      },
    ],
    announcements: [
      {
        id: 'sample-ann-1',
        title: `Sample Announcement (${STUDENT_HOME_DEV_SAMPLE_MARKER})`,
        body: 'Sample campus notice for dev preview only.',
        category: 'academic',
        priority: 'high',
        publishedAtIso: '2026-11-30T07:30:00Z',
        isUnread: true,
      },
    ],
  };
}
