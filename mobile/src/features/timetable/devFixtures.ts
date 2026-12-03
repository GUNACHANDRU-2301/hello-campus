import type {
  DayOrderIndex,
  TimetableConfig,
  TimetableSlotItem,
  TimetableSlotType,
} from '../../repositories/types';
import { getConfigTimeRange, getTemporaryDefaultTimetableConfig } from './slotHelpers';

export const TIMETABLE_DEV_SAMPLE_MARKER = 'TIMETABLE_DEV_SAMPLE_MARKER';

export interface TimetablePayload {
  readonly todayDayOrder: DayOrderIndex;
  readonly currentPeriodNumber: number | null;
  readonly config: TimetableConfig;
  readonly byDayOrder: Record<number, readonly TimetableSlotItem[]>;
}

interface SampleSlotBlueprint {
  readonly periodNumber: number;
  readonly periodSpan?: number;
  readonly courseCode: string;
  readonly subject: string;
  readonly room: string;
  readonly facultyInitials: readonly string[];
  readonly slotType: TimetableSlotType;
}

const bp = (
  periodNumber: number,
  courseCode: string,
  subject: string,
  facultyInitials: readonly string[],
  slotType: TimetableSlotType,
  room: string,
  periodSpan = 1
): SampleSlotBlueprint => ({
  periodNumber,
  periodSpan,
  courseCode,
  subject,
  room,
  facultyInitials,
  slotType,
});

/**
 * Strictly generic dev-only sample timetable data ("Subject A", "Faculty 1", etc.).
 * Guarded by `__DEV__` and labeled Sample data; excluded from release bundles.
 */
function buildGenericSampleDay(day: number, periodsCount: number): readonly SampleSlotBlueprint[] {
  const dayTemplates: Record<number, readonly SampleSlotBlueprint[]> = {
    1: [
      bp(1, 'SUB101', 'Subject A Lab', ['Faculty 1'], 'practical', 'Lab 1', 3),
      bp(4, 'SUB102', 'Subject B', ['Faculty 2'], 'theory', 'Room 101', 2),
      bp(6, 'LIB', 'Library Hour', ['Faculty 4'], 'library', 'Library'),
    ],
    2: [
      bp(1, 'SUB103', 'Subject C', ['Faculty 3'], 'theory', 'Room 102', 2),
      bp(3, 'SUB102', 'Subject B', ['Faculty 2'], 'theory', 'Room 102'),
      bp(4, 'SUB104', 'Subject D Project', ['Faculty 1', 'Faculty 2'], 'project', 'Lab 2', 3),
    ],
    3: [
      bp(1, 'SUB101', 'Subject A', ['Faculty 1'], 'theory', 'Room 103'),
      bp(2, 'SUB102', 'Subject B', ['Faculty 2'], 'theory', 'Room 103'),
      bp(3, 'FREE', 'Free Slot', [], 'free', '—'),
      bp(4, 'SUB103', 'Subject C Lab', ['Faculty 3', 'Faculty 4'], 'practical', 'Lab 1', 3),
    ],
  };

  return (dayTemplates[((day - 1) % 3) + 1] ?? []).filter(
    (item) => item.periodNumber <= periodsCount
  );
}

/**
 * Returns dev-only sample Timetable data ONLY when `__DEV__` is true.
 * Excluded from release bundles via guarded require.
 */
export function getDevTimetableSample(): TimetablePayload | null {
  if (!__DEV__) {
    return null;
  }

  const config = getTemporaryDefaultTimetableConfig();
  const cycle = config.dayOrderCycleLength;
  const periods = config.periods.length;
  const byDayOrder: Record<number, readonly TimetableSlotItem[]> = {};

  for (let day = 1; day <= cycle; day += 1) {
    byDayOrder[day] = buildGenericSampleDay(day, periods).map((item) => {
      const span = Math.min(item.periodSpan ?? 1, periods - item.periodNumber + 1);
      const range = getConfigTimeRange(item.periodNumber, span, config);
      return {
        id: `${TIMETABLE_DEV_SAMPLE_MARKER}-d${day}-p${item.periodNumber}`,
        dayOrder: day,
        periodNumber: item.periodNumber,
        periodSpan: span,
        startTime: range.startTime,
        endTime: range.endTime,
        courseCode: item.courseCode,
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
    config,
    byDayOrder,
  };
}
