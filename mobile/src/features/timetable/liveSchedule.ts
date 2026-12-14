import type { TimetableBreakRule } from '../../config/campusRules';
import type { TimetableConfig, TimetableSlotItem } from '../../repositories/types';
import { extractIstDateString, getIstNowParts, parseHhmmMinutes } from '../shared/istClock';
import {
  formatPeriodRangeLabel,
  getSlotTimeRange,
  getTemporaryDefaultTimetableConfig,
  normalizeDaySlots,
} from './slotHelpers';

export type LiveScheduleStatus =
  | 'LIVE'
  | 'UPCOMING'
  | 'BREAK'
  | 'FREE_PERIOD'
  | 'COMPLETED'
  | 'HOLIDAY'
  | 'NO_CLASSES';

export type SlotLiveStatus = 'LIVE' | 'UPCOMING' | 'FREE_PERIOD' | 'COMPLETED';

export interface CalendarDayContext {
  readonly dateIso?: string;
  readonly dayOrder?: number | null;
  readonly isHoliday?: boolean;
  readonly holidayReason?: string | null;
  readonly isWorkingDay?: boolean;
}

export interface LiveScheduleSummary {
  readonly status: LiveScheduleStatus;
  readonly badgeLabel: string;
  readonly headline: string;
  readonly subtitle: string;
  readonly currentSlot: TimetableSlotItem | null;
  readonly nextSlot: TimetableSlotItem | null;
  readonly activeBreak: TimetableBreakRule | null;
  readonly currentPeriodNumber: number | null;
  readonly slotStatesById: Readonly<Record<string, SlotLiveStatus>>;
  readonly isStaleDate: boolean;
}

interface TimedSlot {
  readonly slot: TimetableSlotItem;
  readonly startMin: number;
  readonly endMin: number;
}

interface TimedBreak {
  readonly rule: TimetableBreakRule;
  readonly startMin: number;
  readonly endMin: number;
}

function buildTimedSlots(
  slots: readonly TimetableSlotItem[],
  config: TimetableConfig
): readonly TimedSlot[] {
  const timed: TimedSlot[] = [];
  for (const slot of slots) {
    const range = getSlotTimeRange(slot, config);
    const startMin = parseHhmmMinutes(range.startTime);
    const endMin = parseHhmmMinutes(range.endTime);
    if (startMin !== null && endMin !== null && endMin > startMin) {
      timed.push({ slot, startMin, endMin });
    }
  }
  return timed.sort((a, b) => a.startMin - b.startMin);
}

function buildTimedBreaks(breaks: readonly TimetableBreakRule[]): readonly TimedBreak[] {
  const timed: TimedBreak[] = [];
  for (const rule of breaks) {
    const startMin = parseHhmmMinutes(rule.startTime);
    const endMin = parseHhmmMinutes(rule.endTime);
    if (startMin !== null && endMin !== null && endMin > startMin) {
      timed.push({ rule, startMin, endMin });
    }
  }
  return timed.sort((a, b) => a.startMin - b.startMin);
}

function buildInactiveStates(
  slots: readonly TimetableSlotItem[]
): Readonly<Record<string, SlotLiveStatus>> {
  const states: Record<string, SlotLiveStatus> = {};
  for (const slot of slots) {
    states[slot.id] = 'COMPLETED';
  }
  return states;
}

/**
 * Resolves exact half-open (`[start, end)`) active period number in Asia/Kolkata.
 * Returns `null` on breaks, outside academic hours, or when timings are unavailable.
 */
export function detectCurrentIstPeriodNumber(
  slots: readonly TimetableSlotItem[],
  now: Date = new Date(),
  config: TimetableConfig = getTemporaryDefaultTimetableConfig()
): number | null {
  const nowMinutes = getIstNowParts(now).minutesSinceMidnight;
  for (const { slot, startMin, endMin } of buildTimedSlots(slots, config)) {
    if (nowMinutes >= startMin && nowMinutes < endMin) {
      return slot.periodNumber;
    }
  }
  return null;
}

/**
 * Resolves live period, break, free-period, upcoming, completed, holiday, and
 * stale-date states cleanly from backend timetable configuration in IST.
 */
export function resolveLiveScheduleState(params: {
  readonly slots: readonly TimetableSlotItem[];
  readonly config?: TimetableConfig | null;
  readonly now?: Date;
  readonly calendarDay?: CalendarDayContext;
}): LiveScheduleSummary {
  const now = params.now ?? new Date();
  const config = params.config ?? getTemporaryDefaultTimetableConfig();
  const periodsPerDay = config.periods.length || getTemporaryDefaultTimetableConfig().periods.length;
  const daySlots = normalizeDaySlots(params.slots, periodsPerDay);
  const ist = getIstNowParts(now);

  const academicDateStr = extractIstDateString(params.calendarDay?.dateIso);
  if (academicDateStr && academicDateStr !== ist.dateStr) {
    return {
      status: 'NO_CLASSES',
      badgeLabel: 'NO LIVE CLASS',
      headline: 'No Live Class',
      subtitle: 'Schedule date changed · refresh for today.',
      currentSlot: null,
      nextSlot: null,
      activeBreak: null,
      currentPeriodNumber: null,
      slotStatesById: buildInactiveStates(daySlots),
      isStaleDate: true,
    };
  }

  const isHoliday = Boolean(params.calendarDay?.isHoliday);
  const isNonWorking =
    isHoliday ||
    params.calendarDay?.isWorkingDay === false ||
    (params.calendarDay?.dayOrder !== undefined &&
      params.calendarDay.dayOrder !== null &&
      params.calendarDay.dayOrder <= 0);
  if (isNonWorking) {
    const reason = params.calendarDay?.holidayReason?.trim();
    return {
      status: isHoliday ? 'HOLIDAY' : 'NO_CLASSES',
      badgeLabel: isHoliday ? 'HOLIDAY' : 'NO LIVE CLASS',
      headline: 'No Live Class',
      subtitle: reason ? `Holiday: ${reason}` : 'Non-working day · no classes scheduled.',
      currentSlot: null,
      nextSlot: null,
      activeBreak: null,
      currentPeriodNumber: null,
      slotStatesById: buildInactiveStates(daySlots),
      isStaleDate: false,
    };
  }

  const timedSlots = buildTimedSlots(daySlots, config);
  const timedBreaks = buildTimedBreaks(config.breaks ?? []);
  const nowMin = ist.minutesSinceMidnight;

  const slotStatesById: Record<string, SlotLiveStatus> = {};
  for (const item of timedSlots) {
    if (nowMin >= item.endMin) {
      slotStatesById[item.slot.id] = 'COMPLETED';
    } else if (nowMin >= item.startMin) {
      slotStatesById[item.slot.id] = item.slot.slotType === 'free' ? 'FREE_PERIOD' : 'LIVE';
    } else {
      slotStatesById[item.slot.id] = 'UPCOMING';
    }
  }

  if (timedSlots.length === 0) {
    return {
      status: 'NO_CLASSES',
      badgeLabel: 'NO LIVE CLASS',
      headline: 'No Live Class',
      subtitle: 'No classes scheduled for today.',
      currentSlot: null,
      nextSlot: null,
      activeBreak: null,
      currentPeriodNumber: null,
      slotStatesById,
      isStaleDate: false,
    };
  }

  const teachingSlots = timedSlots.filter((item) => item.slot.slotType !== 'free');
  const nextTeaching = teachingSlots.find((item) => item.startMin > nowMin)?.slot ?? null;
  const activeSlotItem = timedSlots.find((item) => nowMin >= item.startMin && nowMin < item.endMin);

  if (activeSlotItem) {
    const periodLabel = formatPeriodRangeLabel(activeSlotItem.slot, periodsPerDay);
    if (activeSlotItem.slot.slotType === 'free') {
      return {
        status: 'FREE_PERIOD',
        badgeLabel: `FREE PERIOD · ${periodLabel}`,
        headline: 'Free Period',
        subtitle: nextTeaching
          ? `Next class: ${nextTeaching.subject ?? nextTeaching.courseTitle}`
          : 'No more classes scheduled today.',
        currentSlot: activeSlotItem.slot,
        nextSlot: nextTeaching,
        activeBreak: null,
        currentPeriodNumber: activeSlotItem.slot.periodNumber,
        slotStatesById,
        isStaleDate: false,
      };
    }
    return {
      status: 'LIVE',
      badgeLabel: `LIVE · ${periodLabel}`,
      headline: activeSlotItem.slot.subject ?? activeSlotItem.slot.courseTitle,
      subtitle: activeSlotItem.slot.room,
      currentSlot: activeSlotItem.slot,
      nextSlot: nextTeaching,
      activeBreak: null,
      currentPeriodNumber: activeSlotItem.slot.periodNumber,
      slotStatesById,
      isStaleDate: false,
    };
  }

  const activeBreak =
    timedBreaks.find((item) => nowMin >= item.startMin && nowMin < item.endMin)?.rule ?? null;
  if (activeBreak) {
    return {
      status: 'BREAK',
      badgeLabel: 'BREAK',
      headline: activeBreak.label,
      subtitle: nextTeaching
        ? `Next class: ${nextTeaching.subject ?? nextTeaching.courseTitle}`
        : 'Break time',
      currentSlot: null,
      nextSlot: nextTeaching,
      activeBreak,
      currentPeriodNumber: null,
      slotStatesById,
      isStaleDate: false,
    };
  }

  if (nextTeaching) {
    const dayFirstStart = timedSlots[0]!.startMin;
    const periodLabel = formatPeriodRangeLabel(nextTeaching, periodsPerDay);
    const inUnscheduledPeriod = nowMin >= dayFirstStart;
    return {
      status: inUnscheduledPeriod ? 'FREE_PERIOD' : 'UPCOMING',
      badgeLabel: inUnscheduledPeriod ? 'FREE PERIOD' : `UPCOMING · ${periodLabel}`,
      headline: inUnscheduledPeriod
        ? 'Free Period'
        : (nextTeaching.subject ?? nextTeaching.courseTitle),
      subtitle: inUnscheduledPeriod
        ? `Next class: ${nextTeaching.subject ?? nextTeaching.courseTitle}`
        : nextTeaching.room,
      currentSlot: null,
      nextSlot: nextTeaching,
      activeBreak: null,
      currentPeriodNumber: null,
      slotStatesById,
      isStaleDate: false,
    };
  }

  return {
    status: 'COMPLETED',
    badgeLabel: 'NO LIVE CLASS',
    headline: 'No Live Class',
    subtitle: "Today's classes have completed.",
    currentSlot: null,
    nextSlot: null,
    activeBreak: null,
    currentPeriodNumber: null,
    slotStatesById,
    isStaleDate: false,
  };
}
