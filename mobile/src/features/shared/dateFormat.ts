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
