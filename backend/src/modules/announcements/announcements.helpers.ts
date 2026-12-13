import { ForbiddenError, ValidationError } from '../../errors/AppError';
import { getHodDepartmentIds, isCampusAdmin } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import { toDbCategory, toDbPriority } from './announcements.mappers';
import type { CreateAnnouncementBody, UpdateAnnouncementBody } from './announcements.schema';
import type { AnnouncementRawRecord, UpdateAnnouncementTxInput } from './announcements.types';
import { validateHttpsRegistrationUrl } from './urlValidator';

export interface ResolvedEventMetadata {
  readonly eventTitle: string | null;
  readonly registrationUrl: string | null;
  readonly registrationDeadline: Date | null;
  readonly eventStart: Date | null;
  readonly eventEnd: Date | null;
  readonly venue: string | null;
}

/** Validates event schedule, registration deadline, and strict HTTPS registration link. */
export function resolveAndValidateEventFields(input: {
  readonly eventTitle?: string | null;
  readonly registrationUrl?: string | null;
  readonly registrationDeadlineIso?: string | null;
  readonly eventStartIso?: string | null;
  readonly eventEndIso?: string | null;
  readonly venue?: string | null;
}): ResolvedEventMetadata {
  const eventTitle = input.eventTitle?.trim() || null;
  const venue = input.venue?.trim() || null;
  const registrationUrl = input.registrationUrl?.trim()
    ? validateHttpsRegistrationUrl(input.registrationUrl)
    : null;
  const registrationDeadline = input.registrationDeadlineIso
    ? new Date(input.registrationDeadlineIso)
    : null;
  const eventStart = input.eventStartIso ? new Date(input.eventStartIso) : null;
  const eventEnd = input.eventEndIso ? new Date(input.eventEndIso) : null;

  if (registrationDeadline && !registrationUrl) {
    throw new ValidationError('Registration deadline requires a valid https:// registrationUrl');
  }
  if (eventEnd && !eventStart) {
    throw new ValidationError('eventStartIso is required when eventEndIso is provided');
  }
  if (eventStart && eventEnd && eventEnd.getTime() <= eventStart.getTime()) {
    throw new ValidationError('eventEndIso must be later than eventStartIso');
  }
  return { eventTitle, registrationUrl, registrationDeadline, eventStart, eventEnd, venue };
}

function datesEqual(a: Date | null, b: Date | null): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return a.getTime() === b.getTime();
}

/** Computes only fields that differ from current row; preserves editedAt when nothing changed. */
export function computeAnnouncementPatchDiff(
  existing: AnnouncementRawRecord,
  body: UpdateAnnouncementBody
): {
  readonly changedFields: readonly string[];
  readonly data: UpdateAnnouncementTxInput['data'];
} {
  const data: {
    title?: string;
    body?: string;
    category?: 'ACADEMIC' | 'EXAM' | 'CAMPUS' | 'URGENT';
    priority?: 'NORMAL' | 'IMPORTANT' | 'URGENT' | 'HIGH';
    isPinned?: boolean;
    eventTitle?: string | null;
    registrationUrl?: string | null;
    registrationDeadline?: Date | null;
    eventStart?: Date | null;
    eventEnd?: Date | null;
    venue?: string | null;
  } = {};
  const changedFields: string[] = [];

  if (body.title !== undefined && body.title !== existing.title) {
    data.title = body.title;
    changedFields.push('title');
  }
  if (body.body !== undefined && body.body !== existing.body) {
    data.body = body.body;
    changedFields.push('body');
  }
  if (body.category !== undefined) {
    const dbCat = toDbCategory(body.category);
    if (dbCat !== existing.category) {
      data.category = dbCat;
      changedFields.push('category');
    }
  }
  if (body.priority !== undefined) {
    const dbPrio = toDbPriority(body.priority);
    if (dbPrio !== existing.priority) {
      data.priority = dbPrio;
      changedFields.push('priority');
    }
  }
  if (body.isPinned !== undefined && body.isPinned !== existing.isPinned) {
    data.isPinned = body.isPinned;
    changedFields.push('isPinned');
  }

  const nextEventTitle =
    body.eventTitle === undefined ? existing.eventTitle : body.eventTitle?.trim() || null;
  const nextRegUrl =
    body.registrationUrl === undefined
      ? existing.registrationUrl
      : body.registrationUrl?.trim()
        ? validateHttpsRegistrationUrl(body.registrationUrl)
        : null;
  const nextRegDeadline =
    body.registrationDeadlineIso === undefined
      ? existing.registrationDeadline
      : body.registrationDeadlineIso
        ? new Date(body.registrationDeadlineIso)
        : null;
  const nextStart =
    body.eventStartIso === undefined
      ? existing.eventStart
      : body.eventStartIso
        ? new Date(body.eventStartIso)
        : null;
  const nextEnd =
    body.eventEndIso === undefined
      ? existing.eventEnd
      : body.eventEndIso
        ? new Date(body.eventEndIso)
        : null;
  const nextVenue = body.venue === undefined ? existing.venue : body.venue?.trim() || null;

  resolveAndValidateEventFields({
    eventTitle: nextEventTitle,
    registrationUrl: nextRegUrl,
    registrationDeadlineIso: nextRegDeadline?.toISOString() ?? null,
    eventStartIso: nextStart?.toISOString() ?? null,
    eventEndIso: nextEnd?.toISOString() ?? null,
    venue: nextVenue,
  });

  if (nextEventTitle !== existing.eventTitle) {
    data.eventTitle = nextEventTitle;
    changedFields.push('eventTitle');
  }
  if (nextRegUrl !== existing.registrationUrl) {
    data.registrationUrl = nextRegUrl;
    changedFields.push('registrationUrl');
  }
  if (!datesEqual(nextRegDeadline, existing.registrationDeadline)) {
    data.registrationDeadline = nextRegDeadline;
    changedFields.push('registrationDeadline');
  }
  if (!datesEqual(nextStart, existing.eventStart)) {
    data.eventStart = nextStart;
    changedFields.push('eventStart');
  }
  if (!datesEqual(nextEnd, existing.eventEnd)) {
    data.eventEnd = nextEnd;
    changedFields.push('eventEnd');
  }
  if (nextVenue !== existing.venue) {
    data.venue = nextVenue;
    changedFields.push('venue');
  }

  return { changedFields, data };
}

/** Verifies whether caller is the author or higher-scope admin permitted to edit/soft-delete. */
export function assertCanModifyAnnouncement(
  actor: AuthenticatedUser,
  existing: AnnouncementRawRecord
): void {
  if (isCampusAdmin(actor)) return;
  if (actor.roles.includes('DEPARTMENT_ADMIN')) {
    const hodDepts = getHodDepartmentIds(actor);
    const matchesHodDept =
      existing.audience === 'DEPARTMENT'
        ? existing.targetDepartmentId !== null && hodDepts.includes(existing.targetDepartmentId)
        : existing.audience === 'CLASS'
          ? (existing.targetClassDepartmentId !== null &&
              hodDepts.includes(existing.targetClassDepartmentId)) ||
            existing.targetClassDepartmentIds.some((d) => hodDepts.includes(d))
          : false;
    if (existing.authorUserId === actor.id || matchesHodDept) {
      return;
    }
    throw new ForbiddenError('HOD may only edit or delete announcements within own department');
  }
  if (actor.roles.includes('FACULTY') && existing.authorUserId === actor.id) {
    return;
  }
  throw new ForbiddenError('You are not authorized to modify or delete this announcement');
}

export function buildCreateAuditSummary(body: CreateAnnouncementBody): string {
  return `Published ${body.audience} announcement "${body.title.slice(0, 80)}"`;
}
