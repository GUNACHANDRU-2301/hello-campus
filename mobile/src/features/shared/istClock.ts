export const IST_TIMEZONE = 'Asia/Kolkata';
export const IST_OFFSET_MS = 330 * 60 * 1000;

export interface IstClockParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly dateStr: string;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  readonly minutesSinceMidnight: number;
}

const DATE_ONLY_RE = /^(\d{4}-\d{2}-\d{2})$/;
const HHMM_RE = /^(\d{1,2}):(\d{2})$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Converts any `Date` instant into Asia/Kolkata (`UTC+05:30`) wall-clock components.
 * Uses pure fixed-offset UTC arithmetic so output is identical regardless of device timezone.
 */
export function getIstNowParts(now: Date = new Date()): IstClockParts {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const day = ist.getUTCDate();
  const hour = ist.getUTCHours();
  const minute = ist.getUTCMinutes();
  const second = ist.getUTCSeconds();

  return {
    year,
    month,
    day,
    dateStr: `${year}-${pad2(month)}-${pad2(day)}`,
    hour,
    minute,
    second,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

/** Extracts normalized `YYYY-MM-DD` in Asia/Kolkata from either date-only or ISO strings. */
export function extractIstDateString(dateIso?: string | null): string | null {
  const trimmed = dateIso?.trim();
  if (!trimmed) return null;
  const dateOnly = DATE_ONLY_RE.exec(trimmed);
  if (dateOnly) return dateOnly[1]!;

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return getIstNowParts(parsed).dateStr;
}

/** Computes milliseconds remaining until the next `:00` IST minute boundary. */
export function getMsUntilNextIstMinute(now: Date = new Date()): number {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const secondsIntoMin = ist.getUTCSeconds();
  const msIntoSec = ist.getUTCMilliseconds();
  const remaining = (60 - secondsIntoMin) * 1000 - msIntoSec;
  return Math.max(50, Math.min(60_000, remaining));
}

/** Parses `HH:mm` or `H:mm` into minutes since midnight (`0..1439`), else `null`. */
export function parseHhmmMinutes(hhmm: string): number | null {
  const match = HHMM_RE.exec(hhmm.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}
