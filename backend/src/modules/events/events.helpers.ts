import { ValidationError } from '../../errors/AppError';
import { formatFileSizeLabel } from '../files/fileSniffer';
import { validateHttpsRegistrationUrl } from '../announcements/urlValidator';
import type {
  EventCategoryLower,
  EventDto,
  EventLiveStatus,
  EventRawRecord,
  EventVisibilityLower,
  EventWorkflowStatusLower,
} from './events.types';

export const IST_OFFSET_MS = 330 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Converts an instant into `YYYY-MM-DD` in Asia/Kolkata regardless of host timezone. */
export function toIstDateString(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = pad2(ist.getUTCMonth() + 1);
  const d = pad2(ist.getUTCDate());
  return `${y}-${m}-${d}`;
}

function assertValidCalendarDate(dateStr: string): void {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new ValidationError(`Invalid IST date "${dateStr}". Expected YYYY-MM-DD`);
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (
    probe.getUTCFullYear() !== y ||
    probe.getUTCMonth() !== m - 1 ||
    probe.getUTCDate() !== d
  ) {
    throw new ValidationError(`Invalid calendar date "${dateStr}"`);
  }
}

/** Returns half-open UTC bounds `[startUtc, endExclusiveUtc)` for an Asia/Kolkata calendar date. */
export function getIstDayBoundsUtc(
  dateStr?: string,
  now: Date = new Date()
): { readonly dateStr: string; readonly startUtc: Date; readonly endExclusiveUtc: Date } {
  const target = dateStr?.trim() || toIstDateString(now);
  assertValidCalendarDate(target);
  const startUtc = new Date(`${target}T00:00:00.000+05:30`);
  const endExclusiveUtc = new Date(startUtc.getTime() + 86_400_000);
  return { dateStr: target, startUtc, endExclusiveUtc };
}

/** Parses `YYYY-MM-DD` + `HH:mm` strictly as an Asia/Kolkata instant. */
export function parseIstLocalDateTime(dateStr: string, hhmm: string): Date {
  assertValidCalendarDate(dateStr);
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) {
    throw new ValidationError(`Invalid time "${hhmm}". Expected HH:mm`);
  }
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) {
    throw new ValidationError(`Out-of-range time "${hhmm}". Expected 00:00 to 23:59`);
  }
  return new Date(`${dateStr}T${pad2(hours)}:${pad2(mins)}:00.000+05:30`);
}

export interface ScheduleInput {
  readonly startsAtIso?: string;
  readonly endsAtIso?: string;
  readonly startDate?: string;
  readonly endDate?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly isAllDay?: boolean;
}

/** Resolves and validates half-open timezone-aware `[startsAt, endsAt)` bounds and multi-day flag. */
export function resolveAndValidateEventSchedule(input: ScheduleInput): {
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly isAllDay: boolean;
  readonly isMultiDay: boolean;
} {
  const isAllDay = Boolean(input.isAllDay);
  let startsAt: Date;
  let endsAt: Date;

  if (input.startsAtIso || input.endsAtIso) {
    if (!input.startsAtIso || !input.endsAtIso) {
      throw new ValidationError('Both startsAtIso and endsAtIso are required together');
    }
    startsAt = new Date(input.startsAtIso);
    endsAt = new Date(input.endsAtIso);
  } else if (input.startDate) {
    const startDay = input.startDate;
    const endDay = input.endDate ?? startDay;
    if (isAllDay) {
      startsAt = getIstDayBoundsUtc(startDay).startUtc;
      endsAt = getIstDayBoundsUtc(endDay).endExclusiveUtc;
    } else {
      if (!input.startTime || !input.endTime) {
        throw new ValidationError(
          'startTime and endTime are required when isAllDay is false'
        );
      }
      startsAt = parseIstLocalDateTime(startDay, input.startTime);
      endsAt = parseIstLocalDateTime(endDay, input.endTime);
    }
  } else {
    throw new ValidationError('Event schedule requires startsAtIso/endsAtIso or startDate');
  }

  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    throw new ValidationError('Invalid event schedule timestamp');
  }
  if (endsAt.getTime() <= startsAt.getTime()) {
    throw new ValidationError('Event end time must be strictly after start time');
  }

  // Subtract 1 ms from half-open end so `00:00..next-day 00:00` stays single-day.
  const startIst = toIstDateString(startsAt);
  const inclusiveEndIst = toIstDateString(new Date(endsAt.getTime() - 1));
  return {
    startsAt,
    endsAt,
    isAllDay,
    isMultiDay: startIst !== inclusiveEndIst,
  };
}

/** Validates optional registration HTTPS link cleanly. */
export function resolveRegistrationUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  return validateHttpsRegistrationUrl(trimmed);
}

/** Computes live event status from workflow state and half-open interval `[startsAt, endsAt)`. */
export function computeEventLiveStatus(
  workflowStatus: EventRawRecord['workflowStatus'],
  startsAt: Date,
  endsAt: Date,
  now: Date = new Date()
): EventLiveStatus {
  if (workflowStatus === 'DRAFT' || workflowStatus === 'PENDING_APPROVAL') {
    return workflowStatus;
  }
  if (workflowStatus === 'CANCELLED') return 'CANCELLED';
  if (workflowStatus === 'POSTPONED') return 'POSTPONED';

  const t = now.getTime();
  if (t < startsAt.getTime()) return 'UPCOMING';
  if (t < endsAt.getTime()) return 'HAPPENING_NOW';
  return 'COMPLETED';
}

const LIVE_ORDER: Record<EventLiveStatus, number> = {
  HAPPENING_NOW: 0,
  UPCOMING: 1,
  POSTPONED: 2,
  CANCELLED: 3,
  COMPLETED: 4,
  PENDING_APPROVAL: 5,
  DRAFT: 6,
};

/** Orders today's events: HAPPENING_NOW -> UPCOMING -> POSTPONED/CANCELLED -> COMPLETED. */
export function sortEventsByLivePriority(events: readonly EventDto[]): EventDto[] {
  return [...events].sort((a, b) => {
    const rankDiff = LIVE_ORDER[a.liveStatus] - LIVE_ORDER[b.liveStatus];
    if (rankDiff !== 0) return rankDiff;
    return Date.parse(a.startsAtIso) - Date.parse(b.startsAtIso);
  });
}

export function toDbCategory(val: EventCategoryLower): EventRawRecord['category'] {
  return val.toUpperCase() as EventRawRecord['category'];
}

export function toDbVisibility(val: EventVisibilityLower): EventRawRecord['visibility'] {
  return val.toUpperCase() as EventRawRecord['visibility'];
}

export function mapEventToDto(row: EventRawRecord, now: Date = new Date()): EventDto {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category.toLowerCase() as EventCategoryLower,
    venue: row.venue,
    organizingDepartmentId: row.organizingDepartmentId,
    organizingDepartmentName: row.organizingDepartmentName,
    startsAtIso: row.startsAt.toISOString(),
    endsAtIso: row.endsAt.toISOString(),
    isAllDay: row.isAllDay,
    isMultiDay: row.isMultiDay,
    registrationUrl: row.registrationUrl,
    workflowStatus: row.workflowStatus.toLowerCase() as EventWorkflowStatusLower,
    liveStatus: computeEventLiveStatus(row.workflowStatus, row.startsAt, row.endsAt, now),
    statusReason: row.statusReason,
    visibility: row.visibility.toLowerCase() as EventVisibilityLower,
    targetDepartmentId: row.targetDepartmentId,
    targetDepartmentName: row.targetDepartmentName,
    targetClassIds: row.targetClassIds,
    poster: row.posterFile
      ? {
          fileId: row.posterFile.id,
          url: `/api/v1/files/${row.posterFile.id}/download`,
          mimeType: row.posterFile.detectedMimeType,
          fileName: row.posterFile.originalName,
          sizeBytes: row.posterFile.sizeBytes,
        }
      : null,
    attachments: row.attachments.map((att) => ({
      id: att.id,
      fileId: att.fileId,
      downloadUrl: `/api/v1/files/${att.fileId}/download`,
      mimeType: att.detectedMimeType,
      fileName: att.originalName,
      sizeBytes: att.sizeBytes,
      sizeLabel: formatFileSizeLabel(att.sizeBytes),
    })),
    createdByUserId: row.createdByUserId,
    createdByName: row.createdByName,
    publishedAtIso: row.publishedAt ? row.publishedAt.toISOString() : null,
    reviewedAtIso: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    version: row.version,
    createdAtIso: row.createdAt.toISOString(),
    updatedAtIso: row.updatedAt.toISOString(),
  };
}
