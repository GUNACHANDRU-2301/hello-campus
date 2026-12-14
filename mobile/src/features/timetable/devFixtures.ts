import type {
  DayOrderIndex,
  TimetableConfig,
  TimetableSlotItem,
  TimetableSlotType,
} from '../../repositories/types';
import { getConfigTimeRange } from './slotHelpers';

export const TIMETABLE_DEV_SAMPLE_MARKER = 'TIMETABLE_DEV_SAMPLE_MARKER';

export interface TimetablePayload {
  readonly todayDayOrder: DayOrderIndex;
  readonly dateIso?: string;
  readonly isHoliday?: boolean;
  readonly holidayReason?: string | null;
  readonly isWorkingDay?: boolean;
  readonly currentPeriodNumber: number | null;
  readonly config: TimetableConfig;
  readonly byDayOrder: Record<number, readonly TimetableSlotItem[]>;
}

interface SampleSlotBlueprint {
  readonly periodNumber: number;
  readonly periodSpan?: number;
  readonly subject: string;
  readonly room: string;
  readonly facultyInitials: readonly string[];
  readonly slotType: TimetableSlotType;
}

const bp = (
  periodNumber: number,
  subject: string,
  facultyInitials: readonly string[],
  slotType: TimetableSlotType,
  room: string,
  periodSpan = 1
): SampleSlotBlueprint => ({
  periodNumber,
  periodSpan,
  subject,
  room,
  facultyInitials,
  slotType,
});

/**
 * Exact II MCA 7-period dev-only sample fixture (guarded by `__DEV__`).
 * Excluded from release bundles via guarded require.
 */
const II_MCA_CONFIG: TimetableConfig = {
  dayOrderCycleLength: 6,
  periods: [
    { periodNumber: 1, startTime: '09:00', endTime: '09:50' },
    { periodNumber: 2, startTime: '09:50', endTime: '10:40' },
    { periodNumber: 3, startTime: '10:40', endTime: '11:30' },
    { periodNumber: 4, startTime: '11:50', endTime: '12:40' },
    { periodNumber: 5, startTime: '12:40', endTime: '13:30' },
    { periodNumber: 6, startTime: '13:30', endTime: '14:20' },
    { periodNumber: 7, startTime: '14:20', endTime: '15:15' },
  ],
  breaks: [
    {
      afterPeriod: 3,
      label: 'Break',
      durationLabel: '20 min',
      startTime: '11:30',
      endTime: '11:50',
    },
  ],
};

const II_MCA_DAY_TEMPLATES: Record<number, readonly SampleSlotBlueprint[]> = {
  1: [
    bp(1, 'Major Project', ['VL'], 'project', 'Project Lab', 3),
    bp(4, 'Major Project', ['KS'], 'project', 'Project Lab', 3),
  ],
  2: [
    bp(1, 'Major Project', ['VL'], 'project', 'Project Lab', 3),
    bp(4, 'Major Project', ['VL'], 'project', 'Project Lab'),
    bp(5, 'Major Project', ['PR'], 'project', 'Project Lab'),
    bp(6, 'Major Project', ['VL'], 'project', 'Project Lab'),
    bp(7, 'Library', [], 'library', 'Central Library'),
  ],
  3: [
    bp(1, 'Major Project', ['JK'], 'project', 'Project Lab', 3),
    bp(4, 'Major Project', ['PR'], 'project', 'Project Lab', 2),
    bp(6, 'Major Project', ['KS'], 'project', 'Project Lab'),
    bp(7, 'Major Project', ['PR'], 'project', 'Project Lab'),
  ],
  4: [
    bp(1, 'Major Project', ['JK'], 'project', 'Project Lab', 3),
    bp(4, 'Major Project', ['KS'], 'project', 'Project Lab', 3),
  ],
  5: [
    bp(1, 'Major Project', ['VL'], 'project', 'Project Lab', 3),
    bp(4, 'Major Project', ['JK'], 'project', 'Project Lab', 2),
    bp(6, 'Major Project', ['KS'], 'project', 'Project Lab'),
  ],
  6: [
    bp(1, 'Major Project', ['VL'], 'project', 'Project Lab', 3),
    bp(4, 'Major Project', ['KS'], 'project', 'Project Lab'),
    bp(5, 'VAP-II Python Practical', ['PR'], 'practical', 'Python Lab'),
    bp(6, 'Major Project', ['KS'], 'project', 'Project Lab'),
  ],
};

/** Returns dev-only II MCA sample Timetable data ONLY when `__DEV__` is true. */
export function getDevTimetableSample(): TimetablePayload | null {
  if (!__DEV__) {
    return null;
  }

  const cycle = II_MCA_CONFIG.dayOrderCycleLength;
  const periods = II_MCA_CONFIG.periods.length;
  const byDayOrder: Record<number, readonly TimetableSlotItem[]> = {};

  for (let day = 1; day <= cycle; day += 1) {
    byDayOrder[day] = (II_MCA_DAY_TEMPLATES[day] ?? []).map((item) => {
      const span = Math.min(item.periodSpan ?? 1, periods - item.periodNumber + 1);
      const range = getConfigTimeRange(item.periodNumber, span, II_MCA_CONFIG);
      return {
        id: `${TIMETABLE_DEV_SAMPLE_MARKER}-d${day}-p${item.periodNumber}`,
        dayOrder: day,
        periodNumber: item.periodNumber,
        periodSpan: span,
        startTime: range.startTime,
        endTime: range.endTime,
        courseTitle: item.subject,
        subject: item.subject,
        room: item.room,
        facultyInitials: item.facultyInitials,
        instructorName: item.facultyInitials.join(' · '),
        slotType: item.slotType,
      };
    });
  }

  return {
    todayDayOrder: Math.min(2, cycle),
    currentPeriodNumber: Math.min(4, periods),
    config: II_MCA_CONFIG,
    byDayOrder,
  };
}
