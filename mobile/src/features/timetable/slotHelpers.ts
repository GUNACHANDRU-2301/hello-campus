import { CAMPUS_RULES, type TimetableBreakRule } from '../../config/campusRules';
import type { TimetableConfig, TimetableSlotItem } from '../../repositories/types';

/**
 * TEMPORARY fallback timetable structure built from `CAMPUS_RULES` when
 * a caller does not supply a backend per-class/department `TimetableConfig`.
 */
export function getTemporaryDefaultTimetableConfig(): TimetableConfig {
  return {
    dayOrderCycleLength: CAMPUS_RULES.dayOrderCycleLength,
    periods: CAMPUS_RULES.periodTimes,
    breaks: CAMPUS_RULES.breakAfterPeriods,
  };
}

/** Computes the clamped ending period number for a single or multi-period slot. */
export function getSlotEndPeriod(
  slot: TimetableSlotItem,
  periodsPerDay = CAMPUS_RULES.periodsPerDay
): number {
  const span = Math.max(1, slot.periodSpan ?? 1);
  return Math.min(periodsPerDay, slot.periodNumber + span - 1);
}

/** Returns the effective span inside configured daily period bounds. */
export function getClampedSlotSpan(
  slot: TimetableSlotItem,
  periodsPerDay = CAMPUS_RULES.periodsPerDay
): number {
  return Math.max(1, getSlotEndPeriod(slot, periodsPerDay) - slot.periodNumber + 1);
}

/** True when `periodNumber` falls anywhere inside `slot` (including multi-period spans). */
export function isPeriodInSlot(
  slot: TimetableSlotItem,
  periodNumber: number | null,
  periodsPerDay = CAMPUS_RULES.periodsPerDay
): boolean {
  if (periodNumber === null) return false;
  return periodNumber >= slot.periodNumber && periodNumber <= getSlotEndPeriod(slot, periodsPerDay);
}

/** Formats `P4` or `P4–P6` consistently across Day and Week timetable views. */
export function formatPeriodRangeLabel(
  slot: TimetableSlotItem,
  periodsPerDay = CAMPUS_RULES.periodsPerDay
): string {
  const span = getClampedSlotSpan(slot, periodsPerDay);
  return span > 1
    ? `P${slot.periodNumber}–P${slot.periodNumber + span - 1}`
    : `P${slot.periodNumber}`;
}

/** Resolves start/end times for a period span from a backend `TimetableConfig`. */
export function getConfigTimeRange(
  startPeriod: number,
  span = 1,
  config: TimetableConfig = getTemporaryDefaultTimetableConfig()
): { readonly startTime: string; readonly endTime: string } {
  const times = config.periods;
  if (times.length === 0) {
    return { startTime: '', endTime: '' };
  }
  const endPeriod = Math.min(times.length, startPeriod + Math.max(1, span) - 1);
  const startRule = times.find((t) => t.periodNumber === startPeriod) ?? times[0];
  const endRule = times.find((t) => t.periodNumber === endPeriod) ?? times[times.length - 1];
  return {
    startTime: startRule?.startTime ?? '',
    endTime: endRule?.endTime ?? '',
  };
}

/** Uses explicit slot timestamps when provided, falling back to `TimetableConfig.periods`. */
export function getSlotTimeRange(
  slot: TimetableSlotItem,
  config: TimetableConfig = getTemporaryDefaultTimetableConfig()
): { readonly startTime: string; readonly endTime: string } {
  const maxPeriods = config.periods.length || CAMPUS_RULES.periodsPerDay;
  const cfg = getConfigTimeRange(slot.periodNumber, getClampedSlotSpan(slot, maxPeriods), config);
  return {
    startTime: slot.startTime.trim() || cfg.startTime,
    endTime: slot.endTime.trim() || cfg.endTime,
  };
}

/** Empty-safe lookup for a configured break occurring after any period covered by a slot. */
export function findBreakAfterSlot(
  startPeriod: number,
  endPeriod: number,
  breakRules: readonly TimetableBreakRule[] = CAMPUS_RULES.breakAfterPeriods
): TimetableBreakRule | null {
  if (!Array.isArray(breakRules) || breakRules.length === 0) {
    return null;
  }
  return breakRules.find((b) => b.afterPeriod >= startPeriod && b.afterPeriod <= endPeriod) ?? null;
}

/**
 * Sorts a day's slots, bounds them to configured `periodsPerDay`, and
 * deduplicates periods already covered by an earlier multi-period span.
 */
export function normalizeDaySlots(
  slots: readonly TimetableSlotItem[],
  periodsPerDay = CAMPUS_RULES.periodsPerDay
): readonly TimetableSlotItem[] {
  const sorted = [...slots]
    .filter((s) => s.periodNumber >= 1 && s.periodNumber <= periodsPerDay)
    .sort((a, b) => a.periodNumber - b.periodNumber);

  const normalized: TimetableSlotItem[] = [];
  let nextAllowedPeriod = 1;
  for (const slot of sorted) {
    if (slot.periodNumber < nextAllowedPeriod) {
      continue;
    }
    normalized.push(slot);
    nextAllowedPeriod = getSlotEndPeriod(slot, periodsPerDay) + 1;
  }
  return normalized;
}
