/** Time-of-day greeting used across Student and Faculty home headers. */
export function getGreetingForHour(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Concise month/day label (e.g. "Dec 2") with safe fallback. */
export function formatShortMonthDay(iso: string, fallback = 'Upcoming'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Human-readable relative due countdown (e.g. "Due in 2d", "Due in 4h", "Overdue by 1d"). */
export function formatDueCountdown(dueAtIso: string, now: Date = new Date()): string {
  const due = new Date(dueAtIso);
  if (Number.isNaN(due.getTime())) return 'Due date TBD';
  const diffMs = due.getTime() - now.getTime();
  const absHours = Math.floor(Math.abs(diffMs) / (1000 * 60 * 60));
  const absDays = Math.floor(absHours / 24);

  if (diffMs < 0) {
    if (absDays >= 1) return `Overdue by ${absDays}d`;
    return `Overdue by ${Math.max(1, absHours)}h`;
  }
  if (absDays >= 1) return `Due in ${absDays}d`;
  if (absHours >= 1) return `Due in ${absHours}h`;
  return 'Due soon';
}

function toLocalDayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Day group heading ("Today", "Yesterday", or concise month/day) for notifications. */
export function formatDayGroupLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Earlier';
  if (toLocalDayKey(date) === toLocalDayKey(now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (toLocalDayKey(date) === toLocalDayKey(yesterday)) return 'Yesterday';
  return formatShortMonthDay(iso, 'Earlier');
}

const HHMM_24_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Formats 24-hour `HH:mm` (`"13:00"`) into 12-hour AM/PM (`"1:00 PM"`). */
export function formatTime12h(hhmm: string): string {
  const trimmed = hhmm.trim();
  const match = HHMM_24_RE.exec(trimmed);
  if (!match) return trimmed;
  const hours24 = Number(match[1]);
  const minutes = match[2]!;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${minutes} ${period}`;
}

/** Formats a `[startTime, endTime]` range in 12-hour AM/PM (`"9:00 AM – 9:50 AM"`). */
export function formatTimeRange12h(startTime: string, endTime: string, separator = ' – '): string {
  if (!startTime.trim() && !endTime.trim()) return '';
  return `${formatTime12h(startTime)}${separator}${formatTime12h(endTime)}`;
}

/** Computes a duration label (`"20 min"`, `"40 min"`) directly from 24h start and end times. */
export function computeBreakDurationLabel(startTime: string, endTime: string): string {
  const s = HHMM_24_RE.exec(startTime.trim());
  const e = HHMM_24_RE.exec(endTime.trim());
  if (!s || !e) return '';
  const diff = Number(e[1]) * 60 + Number(e[2]) - (Number(s[1]) * 60 + Number(s[2]));
  return diff > 0 ? `${diff} min` : '';
}
