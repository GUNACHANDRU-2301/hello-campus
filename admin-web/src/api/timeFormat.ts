const HHMM_24_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const TIME_12H_RE = /^(1[0-2]|0?[1-9]):([0-5]\d)\s*(AM|PM)$/i;

/** Parses strict 24-hour `HH:mm` into total minutes since midnight, or `null` when invalid. */
export function toMinutes24h(hhmm: string): number | null {
  const match = HHMM_24_RE.exec(hhmm.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

/** Formats 24-hour `HH:mm` (`"13:00"`) into 12-hour AM/PM (`"1:00 PM"`). */
export function formatTime12h(hhmm: string): string {
  const trimmed = hhmm.trim();
  const match = HHMM_24_RE.exec(trimmed);
  if (!match) return trimmed;
  const hours24 = Number(match[1]);
  const minutes = match[2]!;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${minutes} ${period}`;
}

/** Parses 12-hour AM/PM (`"1:00 PM"`, `"12:00 AM"`) back into 24-hour `HH:mm`, or `null` if invalid. */
export function parseTime12hTo24h(time12h: string): string | null {
  const match = TIME_12H_RE.exec(time12h.trim());
  if (!match) return null;
  const hour12 = Number(match[1]);
  const minute = match[2]!;
  const meridiem = match[3]!.toUpperCase();
  const hours24 =
    meridiem === "AM"
      ? hour12 === 12
        ? 0
        : hour12
      : hour12 === 12
        ? 12
        : hour12 + 12;
  return `${String(hours24).padStart(2, "0")}:${minute}`;
}

/** Extracts 12-hour picker parts (`hour12` 1-12, `minute` 00-59, `period`) from 24-hour `HH:mm`. */
export function from24hParts(hhmm: string): {
  readonly hour12: number;
  readonly minute: string;
  readonly period: "AM" | "PM";
} {
  const match = HHMM_24_RE.exec(hhmm.trim());
  if (!match) return { hour12: 9, minute: "00", period: "AM" };
  const hours24 = Number(match[1]);
  return {
    hour12: hours24 % 12 === 0 ? 12 : hours24 % 12,
    minute: match[2]!,
    period: hours24 >= 12 ? "PM" : "AM",
  };
}

/** Converts 12-hour picker parts into canonical 24-hour `HH:mm`. */
export function to24hString(
  hour12: number,
  minute: string,
  period: "AM" | "PM",
): string {
  const safeHour12 = Math.max(1, Math.min(12, Math.floor(hour12)));
  const safeMin = String(
    Math.max(0, Math.min(59, Number.parseInt(minute, 10) || 0)),
  ).padStart(2, "0");
  const hours24 =
    period === "AM"
      ? safeHour12 === 12
        ? 0
        : safeHour12
      : safeHour12 === 12
        ? 12
        : safeHour12 + 12;
  return `${String(hours24).padStart(2, "0")}:${safeMin}`;
}

/** Computes a duration label (`"20 min"`, `"40 min"`) directly from 24h start and end times. */
export function computeDurationLabel(
  startTime: string,
  endTime: string,
): string {
  const start = toMinutes24h(startTime);
  const end = toMinutes24h(endTime);
  if (start === null || end === null || end <= start) return "";
  return `${end - start} min`;
}

/** Formats a `[startTime, endTime]` window in 12-hour AM/PM (`"9:00 AM–9:50 AM"`). */
export function formatTimeRange12h(
  startTime: string,
  endTime: string,
  separator = "–",
): string {
  if (!startTime.trim() && !endTime.trim()) return "";
  return `${formatTime12h(startTime)}${separator}${formatTime12h(endTime)}`;
}

/** Formats an ISO timestamp using explicit 12-hour AM/PM clock. */
export function formatDateTime12h(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export interface TimetableValidationIssue {
  readonly message: string;
  readonly invalidPeriods: ReadonlySet<number>;
  readonly invalidBreaks: ReadonlySet<number>;
}

/** Validates period/break end-after-start ordering and non-overlapping periods before save. */
export function validateTimetableTimings(
  periods: readonly {
    readonly periodNumber: number;
    readonly startTime: string;
    readonly endTime: string;
  }[],
  breaks: readonly {
    readonly afterPeriod: number;
    readonly label: string;
    readonly startTime: string;
    readonly endTime: string;
  }[],
): TimetableValidationIssue | null {
  const invalidPeriods = new Set<number>();
  const invalidBreaks = new Set<number>();
  const messages: string[] = [];
  const ranges: Array<{ periodNumber: number; start: number; end: number }> =
    [];

  for (const p of periods) {
    const start = toMinutes24h(p.startTime);
    const end = toMinutes24h(p.endTime);
    if (start === null || end === null || end <= start) {
      invalidPeriods.add(p.periodNumber);
      messages.push(`Period ${p.periodNumber}: start must be before end`);
      continue;
    }
    for (const prev of ranges) {
      if (start < prev.end && prev.start < end) {
        invalidPeriods.add(p.periodNumber);
        messages.push(
          `Period ${p.periodNumber}: overlaps Period ${prev.periodNumber}`,
        );
      }
    }
    ranges.push({ periodNumber: p.periodNumber, start, end });
  }
  for (const [idx, b] of breaks.entries()) {
    const start = toMinutes24h(b.startTime);
    const end = toMinutes24h(b.endTime);
    if (start === null || end === null || end <= start) {
      invalidBreaks.add(idx);
      const name = b.label.trim() || `Break after P${b.afterPeriod}`;
      messages.push(`${name}: start must be before end`);
    }
  }
  if (messages.length === 0) return null;
  return { message: messages[0]!, invalidPeriods, invalidBreaks };
}

/** Adds minutes to a 24h `HH:mm` clock value (clamped to `23:59`). */
export function addMinutes24h(hhmm: string, mins: number): string {
  const start = toMinutes24h(hhmm) ?? 9 * 60;
  const clamped = Math.max(
    0,
    Math.min(23 * 60 + 59, start + Math.max(0, mins)),
  );
  const hh = String(Math.floor(clamped / 60)).padStart(2, "0");
  const mm = String(clamped % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export interface QuickFillParams {
  readonly firstStartTime: string;
  readonly periodLengthMinutes: number;
  readonly periodsPerDay: number;
  readonly breakAfterPeriod: number | null;
  readonly breakLengthMinutes: number;
  readonly breakLabel: string;
  readonly periodOverrides?: Readonly<Record<number, number>>;
}

/** Auto-generates sequential 24h period timings and breaks, shifting periods after the break. */
export function generateQuickFillSchedule(params: QuickFillParams) {
  const count = Math.max(1, Math.min(12, Math.floor(params.periodsPerDay)));
  const baseLen = Math.max(10, Math.min(180, params.periodLengthMinutes));
  const periods = [];
  const breaks = [];
  let cursor = params.firstStartTime || "09:00";

  for (let n = 1; n <= count; n += 1) {
    const override = params.periodOverrides?.[n];
    const len =
      typeof override === "number" && Number.isFinite(override) && override > 0
        ? Math.min(180, override)
        : baseLen;
    const endTime = addMinutes24h(cursor, len);
    periods.push({ periodNumber: n, startTime: cursor, endTime });
    cursor = endTime;
    if (
      params.breakAfterPeriod === n &&
      params.breakLengthMinutes > 0 &&
      n < count
    ) {
      const breakEnd = addMinutes24h(cursor, params.breakLengthMinutes);
      breaks.push({
        afterPeriod: n,
        label: params.breakLabel.trim() || "Break",
        durationLabel: `${params.breakLengthMinutes} min`,
        startTime: cursor,
        endTime: breakEnd,
      });
      cursor = breakEnd;
    }
  }
  return { periods, breaks };
}

export const II_MCA_PRESET_PARAMS: QuickFillParams = {
  firstStartTime: "09:00",
  periodLengthMinutes: 50,
  periodsPerDay: 7,
  breakAfterPeriod: 3,
  breakLengthMinutes: 20,
  breakLabel: "Break",
  periodOverrides: { 7: 55 },
};
