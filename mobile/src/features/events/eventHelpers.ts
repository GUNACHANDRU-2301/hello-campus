import type {
  CreateEventRequestInput,
  EventCategory,
  EventItemModel,
  EventLiveStatus,
} from '../../repositories/types';
import { validateOptionalHttpsUrl } from '../../utils/urlValidator';
import {
  extractIstDateString,
  getIstNowParts,
  parseHhmmMinutes,
} from '../shared/istClock';

export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  campus: 'Campus',
  academic: 'Academic',
  cultural: 'Cultural',
  sports: 'Sports',
  workshop: 'Workshop',
  seminar: 'Seminar',
  club: 'Club',
  placement: 'Placement',
};

const PRIORITY_ORDER: Record<EventLiveStatus, number> = {
  HAPPENING_NOW: 0,
  UPCOMING: 1,
  POSTPONED: 2,
  CANCELLED: 3,
  COMPLETED: 4,
  PENDING_APPROVAL: 5,
  DRAFT: 6,
};

/** Computes live Asia/Kolkata event status purely from workflowStatus and `[startsAt, endsAt)`. */
export function computeEventLiveStatus(
  event: Pick<EventItemModel, 'workflowStatus' | 'startsAtIso' | 'endsAtIso'>,
  now: Date = new Date()
): EventLiveStatus {
  if (event.workflowStatus === 'cancelled') return 'CANCELLED';
  if (event.workflowStatus === 'postponed') return 'POSTPONED';
  if (event.workflowStatus === 'draft') return 'DRAFT';
  if (event.workflowStatus === 'pending_approval') return 'PENDING_APPROVAL';

  const nowMs = now.getTime();
  const startsMs = Date.parse(event.startsAtIso);
  const endsMs = Date.parse(event.endsAtIso);
  if (Number.isNaN(startsMs) || Number.isNaN(endsMs)) return 'UPCOMING';
  if (nowMs < startsMs) return 'UPCOMING';
  if (nowMs >= endsMs) return 'COMPLETED';
  return 'HAPPENING_NOW';
}

export function sortEventsForHomeDashboard(
  events: readonly EventItemModel[],
  now: Date = new Date()
): readonly EventItemModel[] {
  return [...events]
    .filter((ev) => ev.workflowStatus === 'published' || ev.workflowStatus === 'postponed' || ev.workflowStatus === 'cancelled')
    .sort((a, b) => {
      const sa = computeEventLiveStatus(a, now);
      const sb = computeEventLiveStatus(b, now);
      const pDiff = PRIORITY_ORDER[sa] - PRIORITY_ORDER[sb];
      if (pDiff !== 0) return pDiff;
      return (Date.parse(a.startsAtIso) || 0) - (Date.parse(b.startsAtIso) || 0);
    });
}

function formatIstShortDate(iso: string): string {
  const parts = getIstNowParts(new Date(iso));
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[parts.month - 1] ?? ''} ${parts.day}`;
}

function formatIstTime12h(iso: string): string {
  const parts = getIstNowParts(new Date(iso));
  const period = parts.hour >= 12 ? 'PM' : 'AM';
  const h12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  return `${h12}:${String(parts.minute).padStart(2, '0')} ${period}`;
}

/** Formats event dates and times consistently in Asia/Kolkata with 12-hour clock. */
export function formatEventScheduleSummary(
  event: Pick<EventItemModel, 'startsAtIso' | 'endsAtIso' | 'isAllDay' | 'isMultiDay'>
): string {
  const startDateLabel = formatIstShortDate(event.startsAtIso);
  if (event.isAllDay) {
    const inclusiveEndMs = Date.parse(event.endsAtIso) - 1000;
    const endIso = Number.isNaN(inclusiveEndMs) ? event.endsAtIso : new Date(inclusiveEndMs).toISOString();
    const endDateLabel = formatIstShortDate(endIso);
    if (event.isMultiDay && startDateLabel !== endDateLabel) {
      return `${startDateLabel} – ${endDateLabel} · All Day (IST)`;
    }
    return `${startDateLabel} · All Day (IST)`;
  }

  const startTime = formatIstTime12h(event.startsAtIso);
  const endDateLabel = formatIstShortDate(event.endsAtIso);
  const endTime = formatIstTime12h(event.endsAtIso);
  if (event.isMultiDay || startDateLabel !== endDateLabel) {
    return `${startDateLabel}, ${startTime} – ${endDateLabel}, ${endTime} IST`;
  }
  return `${startDateLabel} · ${startTime} – ${endTime} IST`;
}

export function getEventStatusPresentation(liveStatus: EventLiveStatus): {
  readonly label: string;
  readonly tone: 'lime' | 'info' | 'warning' | 'danger' | 'neutral';
} {
  if (liveStatus === 'HAPPENING_NOW') return { label: 'HAPPENING NOW', tone: 'lime' };
  if (liveStatus === 'UPCOMING') return { label: 'UPCOMING', tone: 'info' };
  if (liveStatus === 'POSTPONED') return { label: 'POSTPONED', tone: 'warning' };
  if (liveStatus === 'CANCELLED') return { label: 'CANCELLED', tone: 'danger' };
  if (liveStatus === 'PENDING_APPROVAL') return { label: 'PENDING APPROVAL', tone: 'warning' };
  return { label: liveStatus, tone: 'neutral' };
}

/** Validates whether an event overlaps the current Asia/Kolkata date `[00:00 IST, 24:00 IST)`. */
export function isEventOnIstDate(
  event: Pick<EventItemModel, 'startsAtIso' | 'endsAtIso'>,
  istDateStr: string
): boolean {
  const dayStartMs = Date.parse(`${istDateStr}T00:00:00.000+05:30`);
  const dayEndMs = dayStartMs + 24 * 60 * 60 * 1000;
  const startsMs = Date.parse(event.startsAtIso);
  const endsMs = Date.parse(event.endsAtIso);
  if (Number.isNaN(dayStartMs) || Number.isNaN(startsMs) || Number.isNaN(endsMs)) return false;
  return startsMs < dayEndMs && endsMs > dayStartMs;
}

export function filterMobileEvents(
  events: readonly EventItemModel[],
  opts: {
    readonly tab: 'today' | 'upcoming' | 'past' | 'requests';
    readonly search: string;
    readonly category: EventCategory | 'all';
    readonly now: Date;
    readonly currentUserId?: string;
  }
): readonly EventItemModel[] {
  const todayIst = getIstNowParts(opts.now).dateStr;
  const nowMs = opts.now.getTime();
  const q = opts.search.trim().toLowerCase();

  return events
    .filter((ev) => {
      if (opts.tab === 'requests') {
        if (opts.currentUserId && ev.createdByUserId !== opts.currentUserId) {
          return ev.workflowStatus === 'pending_approval' || ev.workflowStatus === 'draft';
        }
        return true;
      }
      if (ev.workflowStatus === 'draft' || ev.workflowStatus === 'pending_approval') {
        return false;
      }
      if (opts.tab === 'today') return isEventOnIstDate(ev, todayIst);
      if (opts.tab === 'upcoming') {
        if (ev.workflowStatus === 'cancelled') return false;
        return Date.parse(ev.endsAtIso) > nowMs;
      }
      if (opts.tab === 'past') {
        return Date.parse(ev.endsAtIso) <= nowMs;
      }
      return true;
    })
    .filter((ev) => {
      if (opts.category !== 'all' && ev.category !== opts.category) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q) ||
        (ev.organizingDepartmentName ?? '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (opts.tab === 'past') {
        return (Date.parse(b.startsAtIso) || 0) - (Date.parse(a.startsAtIso) || 0);
      }
      const sa = computeEventLiveStatus(a, opts.now);
      const sb = computeEventLiveStatus(b, opts.now);
      const pDiff = PRIORITY_ORDER[sa] - PRIORITY_ORDER[sb];
      if (pDiff !== 0) return pDiff;
      return (Date.parse(a.startsAtIso) || 0) - (Date.parse(b.startsAtIso) || 0);
    });
}

export interface FacultyEventDraftErrors {
  readonly title?: string;
  readonly venue?: string;
  readonly description?: string;
  readonly schedule?: string;
  readonly registrationUrl?: string;
  readonly targetClassIds?: string;
}

export function validateFacultyEventDraft(
  draft: CreateEventRequestInput
): FacultyEventDraftErrors {
  const errors: {
    title?: string;
    venue?: string;
    description?: string;
    schedule?: string;
    registrationUrl?: string;
    targetClassIds?: string;
  } = {};

  if (draft.title.trim().length < 2) errors.title = 'Enter an event title (min 2 chars).';
  if (draft.venue.trim().length < 2) errors.venue = 'Enter an event venue (min 2 chars).';
  if (!draft.description.trim()) errors.description = 'Enter event details.';
  const startDate = extractIstDateString(draft.startDate);
  const endDate = extractIstDateString(draft.endDate || draft.startDate);
  if (!startDate || !endDate || endDate < startDate) {
    errors.schedule = 'End date must be on or after start date.';
  } else if (!draft.isAllDay) {
    const st = parseHhmmMinutes(draft.startTime ?? '');
    const et = parseHhmmMinutes(draft.endTime ?? '');
    if (st === null || et === null) {
      errors.schedule = 'Enter valid 24h IST times (HH:MM).';
    } else if (endDate === startDate && et <= st) {
      errors.schedule = 'End time must be after start time.';
    }
  }
  const urlErr = validateOptionalHttpsUrl(draft.registrationUrl ?? '');
  if (urlErr) errors.registrationUrl = urlErr;
  if (draft.visibility === 'class' && (!draft.targetClassIds || draft.targetClassIds.length === 0)) {
    errors.targetClassIds = 'Select at least one taught class.';
  }
  return errors;
}
