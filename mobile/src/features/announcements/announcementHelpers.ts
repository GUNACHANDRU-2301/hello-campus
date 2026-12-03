import type {
  AnnouncementItemModel,
  NotificationItemModel,
  NotificationTargetKind,
  UserRole,
} from '../../repositories/types';
import { formatDayGroupLabel } from '../shared/dateFormat';

export interface NotificationDayGroup {
  readonly dayLabel: string;
  readonly items: readonly NotificationItemModel[];
}

/** Sorts pinned announcements first, then descending by publication timestamp. */
export function sortPinnedRecentFirst(
  items: readonly AnnouncementItemModel[]
): readonly AnnouncementItemModel[] {
  return [...items].sort((a, b) => {
    const pinDiff = (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    return (Date.parse(b.publishedAtIso) || 0) - (Date.parse(a.publishedAtIso) || 0);
  });
}

/** Groups notifications recent-first into Today, Yesterday, and calendar date sections. */
export function groupNotificationsByDay(
  items: readonly NotificationItemModel[]
): readonly NotificationDayGroup[] {
  const sorted = [...items].sort(
    (a, b) => (Date.parse(b.createdAtIso) || 0) - (Date.parse(a.createdAtIso) || 0)
  );
  const groups = new Map<string, NotificationItemModel[]>();
  for (const item of sorted) {
    const dayLabel = formatDayGroupLabel(item.createdAtIso);
    const list = groups.get(dayLabel);
    if (list) list.push(item);
    else groups.set(dayLabel, [item]);
  }
  return Array.from(groups.entries()).map(([dayLabel, groupItems]) => ({
    dayLabel,
    items: groupItems,
  }));
}

/** Combines a calendar Date with a 24h `HH:MM` string into an ISO timestamp, or `null` if invalid. */
export function combineDateAndTimeIso(baseDate: Date, hhmm: string): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    h,
    m,
    0,
    0
  ).toISOString();
}

/** Maps a notification target kind + role to the destination tab route inside `MainTabs`. */
export function resolveNotificationTabRoute(
  targetKind: NotificationTargetKind,
  role: UserRole
): string {
  if (role === 'faculty') {
    if (targetKind === 'assignment') return 'FacultyAssignmentsTab';
    if (targetKind === 'attendance') return 'FacultyAttendanceTab';
    return 'ClassesTab';
  }
  if (targetKind === 'assignment') return 'AssignmentsTab';
  if (targetKind === 'attendance') return 'AttendanceTab';
  return 'TimetableTab';
}
