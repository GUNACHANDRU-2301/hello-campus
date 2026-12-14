import { ConflictError, ForbiddenError, NotFoundError } from '../../errors/AppError';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { StorageProvider } from '../files/storage.interface';
import type { PushOutboxService } from '../notifications/pushOutbox.service';
import { persistEventUploadedFiles } from './events.files';
import {
  getIstDayBoundsUtc,
  mapEventToDto,
  resolveAndValidateEventSchedule,
  resolveRegistrationUrl,
  sortEventsByLivePriority,
  toDbCategory,
  toDbVisibility,
} from './events.helpers';
import type { EventsRepository } from './events.repository';
import type {
  CreateEventBody,
  ListEventsQuery,
  PostponeEventBody,
  StatusReasonBody,
  TodayEventsQuery,
  UpdateEventBody,
} from './events.schema';
import {
  assertEventManagerScope,
  hasEventReadVisibility,
  resolveAndAuthorizeEventTargets,
  resolveEventViewerContext,
} from './events.scope';
import type { EventAuditEntryDto, EventDto } from './events.types';

export interface EventsService {
  listEvents(actor: AuthenticatedUser, query: ListEventsQuery): Promise<readonly EventDto[]>;
  getTodayEvents(actor: AuthenticatedUser, query: TodayEventsQuery): Promise<readonly EventDto[]>;
  getEventById(actor: AuthenticatedUser, eventId: string): Promise<EventDto>;
  listEventHistory(
    actor: AuthenticatedUser,
    eventId: string
  ): Promise<readonly EventAuditEntryDto[]>;
  createEvent(
    actor: AuthenticatedUser,
    body: CreateEventBody,
    posterFile?: { readonly buffer: Buffer; readonly originalname: string } | null,
    attachmentFiles?: readonly { readonly buffer: Buffer; readonly originalname: string }[]
  ): Promise<EventDto>;
  updateEvent(
    actor: AuthenticatedUser,
    eventId: string,
    body: UpdateEventBody,
    posterFile?: { readonly buffer: Buffer; readonly originalname: string } | null,
    attachmentFiles?: readonly { readonly buffer: Buffer; readonly originalname: string }[]
  ): Promise<EventDto>;
  submitEvent(actor: AuthenticatedUser, eventId: string): Promise<EventDto>;
  approveEvent(actor: AuthenticatedUser, eventId: string): Promise<EventDto>;
  rejectEvent(
    actor: AuthenticatedUser,
    eventId: string,
    body: StatusReasonBody
  ): Promise<EventDto>;
  publishEvent(actor: AuthenticatedUser, eventId: string): Promise<EventDto>;
  cancelEvent(
    actor: AuthenticatedUser,
    eventId: string,
    body: StatusReasonBody
  ): Promise<EventDto>;
  postponeEvent(
    actor: AuthenticatedUser,
    eventId: string,
    body: PostponeEventBody
  ): Promise<EventDto>;
  softDeleteEvent(actor: AuthenticatedUser, eventId: string): Promise<void>;
}

/** Coordinates Campus Events queries, workflow state transitions, R2/local storage cleanup, and push flush. */
export function createEventsService(
  repo: EventsRepository,
  storage: StorageProvider,
  pushOutbox?: Pick<PushOutboxService, 'triggerFlush'>
): EventsService {
  return {
    async listEvents(actor, query) {
      const now = new Date();
      const ctx = await resolveEventViewerContext(repo, actor);
      const rows = await repo.listVisibleEvents(ctx);
      const { startUtc, endExclusiveUtc } = getIstDayBoundsUtc(query.date, now);
      const search = query.search?.toLowerCase();

      return rows
        .filter((row) => hasEventReadVisibility(actor, row, ctx))
        .filter((row) => {
          if (query.filter === 'today') {
            const isPublicStatus =
              row.workflowStatus === 'PUBLISHED' ||
              row.workflowStatus === 'POSTPONED' ||
              row.workflowStatus === 'CANCELLED';
            if (!isPublicStatus) return false;
            return (
              row.startsAt.getTime() < endExclusiveUtc.getTime() &&
              row.endsAt.getTime() > startUtc.getTime()
            );
          }
          if (query.filter === 'upcoming') {
            return (
              (row.workflowStatus === 'PUBLISHED' || row.workflowStatus === 'POSTPONED') &&
              row.endsAt.getTime() > now.getTime()
            );
          }
          if (query.filter === 'past') {
            return (
              (row.workflowStatus === 'PUBLISHED' || row.workflowStatus === 'CANCELLED') &&
              row.endsAt.getTime() <= now.getTime()
            );
          }
          return true;
        })
        .map((row) => mapEventToDto(row, now))
        .filter((item) => {
          if (query.category && item.category !== query.category) return false;
          if (query.workflowStatus && item.workflowStatus !== query.workflowStatus) return false;
          if (
            query.departmentId &&
            item.organizingDepartmentId !== query.departmentId &&
            item.targetDepartmentId !== query.departmentId
          ) {
            return false;
          }
          if (search) {
            const hay = `${item.title}\n${item.description}\n${item.venue}`.toLowerCase();
            if (!hay.includes(search)) return false;
          }
          return true;
        });
    },

    async getTodayEvents(actor, query) {
      const now = new Date();
      const ctx = await resolveEventViewerContext(repo, actor);
      const rows = await repo.listVisibleEvents(ctx);
      const { startUtc, endExclusiveUtc } = getIstDayBoundsUtc(query.date, now);

      const todayDtos = rows
        .filter((row) => hasEventReadVisibility(actor, row, ctx))
        .filter(
          (row) =>
            (row.workflowStatus === 'PUBLISHED' ||
              row.workflowStatus === 'POSTPONED' ||
              row.workflowStatus === 'CANCELLED') &&
            row.startsAt.getTime() < endExclusiveUtc.getTime() &&
            row.endsAt.getTime() > startUtc.getTime()
        )
        .map((row) => mapEventToDto(row, now));

      return sortEventsByLivePriority(todayDtos);
    },

    async getEventById(actor, eventId) {
      const now = new Date();
      const [row, ctx] = await Promise.all([
        repo.findEventById(eventId),
        resolveEventViewerContext(repo, actor),
      ]);
      if (!row || row.deletedAt !== null) throw new NotFoundError('Event not found');
      if (!hasEventReadVisibility(actor, row, ctx)) {
        throw new ForbiddenError('You do not have access to this event');
      }
      return mapEventToDto(row, now);
    },

    async listEventHistory(actor, eventId) {
      const existing = await repo.findEventById(eventId);
      if (!existing || existing.deletedAt !== null) throw new NotFoundError('Event not found');
      if (existing.createdByUserId !== actor.id) {
        assertEventManagerScope(actor, existing);
      }
      return repo.listEventAudits(eventId);
    },

    async createEvent(actor, body, posterFile = null, attachmentFiles = []) {
      const targets = await resolveAndAuthorizeEventTargets(repo, actor, body);
      const schedule = resolveAndValidateEventSchedule(body);
      const registrationUrl = resolveRegistrationUrl(body.registrationUrl);
      const workflowStatus = body.publish
        ? 'PUBLISHED'
        : body.submitForApproval
          ? 'PENDING_APPROVAL'
          : 'DRAFT';

      const uploaded = await persistEventUploadedFiles(storage, posterFile, attachmentFiles, 0);
      try {
        const created = await repo.createEvent({
          title: body.title,
          description: body.description,
          category: toDbCategory(body.category),
          venue: body.venue,
          organizingDepartmentId: targets.organizingDepartmentId,
          startsAt: schedule.startsAt,
          endsAt: schedule.endsAt,
          isAllDay: schedule.isAllDay,
          isMultiDay: schedule.isMultiDay,
          registrationUrl,
          workflowStatus,
          visibility: toDbVisibility(body.visibility),
          targetDepartmentId: targets.targetDepartmentId,
          targetClassIds: targets.targetClassIds,
          createdByUserId: actor.id,
          poster: uploaded.poster,
          attachments: uploaded.attachments,
        });
        if (workflowStatus === 'PUBLISHED' || workflowStatus === 'PENDING_APPROVAL') {
          pushOutbox?.triggerFlush();
        }
        return mapEventToDto(created);
      } catch (err) {
        await Promise.all(
          uploaded.savedKeys.map((key) => storage.delete(key).catch(() => undefined))
        );
        throw err;
      }
    },

    async updateEvent(actor, eventId, body, posterFile = null, attachmentFiles = []) {
      const existing = await repo.findEventById(eventId);
      if (!existing || existing.deletedAt !== null) throw new NotFoundError('Event not found');
      if (existing.workflowStatus === 'CANCELLED') {
        throw new ConflictError('Cancelled events cannot be edited');
      }

      const isCreatorEditable =
        existing.createdByUserId === actor.id &&
        (existing.workflowStatus === 'DRAFT' || existing.workflowStatus === 'PENDING_APPROVAL');
      if (!isCreatorEditable) {
        assertEventManagerScope(actor, existing);
      }

      const nextVisibility = body.visibility ?? (existing.visibility.toLowerCase() as 'college' | 'department' | 'class');
      const targets = await resolveAndAuthorizeEventTargets(repo, actor, {
        visibility: nextVisibility,
        targetDepartmentId:
          body.targetDepartmentId !== undefined
            ? body.targetDepartmentId
            : nextVisibility === 'department'
              ? existing.targetDepartmentId
              : null,
        targetClassIds:
          body.targetClassIds !== undefined
            ? body.targetClassIds
            : nextVisibility === 'class'
              ? existing.targetClassIds
              : [],
        organizingDepartmentId:
          body.organizingDepartmentId !== undefined
            ? body.organizingDepartmentId
            : existing.organizingDepartmentId,
        publish: existing.workflowStatus === 'PUBLISHED' || existing.workflowStatus === 'POSTPONED',
      });

      const hasScheduleInput =
        body.startsAtIso !== undefined ||
        body.endsAtIso !== undefined ||
        body.startDate !== undefined ||
        body.endDate !== undefined ||
        body.startTime !== undefined ||
        body.endTime !== undefined ||
        body.isAllDay !== undefined;
      const schedule = hasScheduleInput
        ? resolveAndValidateEventSchedule({
            startsAtIso: body.startsAtIso,
            endsAtIso: body.endsAtIso,
            startDate: body.startDate,
            endDate: body.endDate,
            startTime: body.startTime,
            endTime: body.endTime,
            isAllDay: body.isAllDay ?? existing.isAllDay,
          })
        : null;

      const removedCount = body.removeAttachmentIds
        ? existing.attachments.filter((a) => body.removeAttachmentIds!.includes(a.id)).length
        : 0;
      const remainingCount = existing.attachments.length - removedCount;
      const uploaded = await persistEventUploadedFiles(
        storage,
        posterFile,
        attachmentFiles,
        remainingCount
      );

      try {
        const updated = await repo.updateEvent({
          eventId,
          actorUserId: actor.id,
          data: {
            ...(body.title !== undefined ? { title: body.title } : {}),
            ...(body.description !== undefined ? { description: body.description } : {}),
            ...(body.category !== undefined ? { category: toDbCategory(body.category) } : {}),
            ...(body.venue !== undefined ? { venue: body.venue } : {}),
            organizingDepartmentId: targets.organizingDepartmentId,
            visibility: toDbVisibility(nextVisibility),
            targetDepartmentId: targets.targetDepartmentId,
            ...(schedule
              ? {
                  startsAt: schedule.startsAt,
                  endsAt: schedule.endsAt,
                  isAllDay: schedule.isAllDay,
                  isMultiDay: schedule.isMultiDay,
                }
              : {}),
            ...(body.registrationUrl !== undefined
              ? { registrationUrl: resolveRegistrationUrl(body.registrationUrl) }
              : {}),
          },
          replaceTargetClassIds: targets.targetClassIds,
          removePoster: body.removePoster,
          newPoster: uploaded.poster,
          removeAttachmentIds: body.removeAttachmentIds,
          newAttachments: uploaded.attachments,
          notifyUpdated:
            existing.workflowStatus === 'PUBLISHED' || existing.workflowStatus === 'POSTPONED',
        });
        if (updated.workflowStatus === 'PUBLISHED' || updated.workflowStatus === 'POSTPONED') {
          pushOutbox?.triggerFlush();
        }
        return mapEventToDto(updated);
      } catch (err) {
        await Promise.all(
          uploaded.savedKeys.map((key) => storage.delete(key).catch(() => undefined))
        );
        throw err;
      }
    },

    async submitEvent(actor, eventId) {
      const existing = await repo.findEventById(eventId);
      if (!existing || existing.deletedAt !== null) throw new NotFoundError('Event not found');
      if (existing.createdByUserId !== actor.id) {
        assertEventManagerScope(actor, existing);
      } else if (!actor.permissions.includes('event:submit')) {
        throw new ForbiddenError('Insufficient permissions to submit events');
      }
      const row = await repo.transitionEventStatus({
        eventId,
        actorUserId: actor.id,
        allowedFrom: ['DRAFT'],
        nextStatus: 'PENDING_APPROVAL',
        auditAction: 'EVENT_SUBMITTED_FOR_APPROVAL',
        auditSummary: `Submitted "${existing.title}" for approval`,
        notificationKind: 'SUBMITTED',
      });
      pushOutbox?.triggerFlush();
      return mapEventToDto(row);
    },

    async approveEvent(actor, eventId) {
      const existing = await repo.findEventById(eventId);
      if (!existing || existing.deletedAt !== null) throw new NotFoundError('Event not found');
      assertEventManagerScope(actor, existing, { requireApprovalPermission: true });

      const row = await repo.transitionEventStatus({
        eventId,
        actorUserId: actor.id,
        allowedFrom: ['PENDING_APPROVAL'],
        nextStatus: 'PUBLISHED',
        auditAction: 'EVENT_APPROVED',
        auditSummary: `Approved and published "${existing.title}"`,
        statusReason: null,
        setPublished: true,
        setReviewed: true,
        notificationKind: 'APPROVED',
        alsoNotifyAudiencePublished: true,
      });
      pushOutbox?.triggerFlush();
      return mapEventToDto(row);
    },

    async rejectEvent(actor, eventId, body) {
      const existing = await repo.findEventById(eventId);
      if (!existing || existing.deletedAt !== null) throw new NotFoundError('Event not found');
      assertEventManagerScope(actor, existing, { requireApprovalPermission: true });

      const row = await repo.transitionEventStatus({
        eventId,
        actorUserId: actor.id,
        allowedFrom: ['PENDING_APPROVAL'],
        nextStatus: 'DRAFT',
        auditAction: 'EVENT_REJECTED',
        auditSummary: `Returned "${existing.title}": ${body.statusReason}`,
        statusReason: body.statusReason,
        setReviewed: true,
        notificationKind: 'REJECTED',
      });
      pushOutbox?.triggerFlush();
      return mapEventToDto(row);
    },

    async publishEvent(actor, eventId) {
      const existing = await repo.findEventById(eventId);
      if (!existing || existing.deletedAt !== null) throw new NotFoundError('Event not found');
      assertEventManagerScope(actor, existing);

      const row = await repo.transitionEventStatus({
        eventId,
        actorUserId: actor.id,
        allowedFrom: ['DRAFT', 'POSTPONED'],
        nextStatus: 'PUBLISHED',
        auditAction: 'EVENT_PUBLISHED',
        auditSummary: `Published "${existing.title}"`,
        statusReason: null,
        setPublished: true,
        notificationKind: 'PUBLISHED',
      });
      pushOutbox?.triggerFlush();
      return mapEventToDto(row);
    },

    async cancelEvent(actor, eventId, body) {
      const existing = await repo.findEventById(eventId);
      if (!existing || existing.deletedAt !== null) throw new NotFoundError('Event not found');
      assertEventManagerScope(actor, existing);

      const row = await repo.transitionEventStatus({
        eventId,
        actorUserId: actor.id,
        allowedFrom: ['PUBLISHED', 'POSTPONED'],
        nextStatus: 'CANCELLED',
        auditAction: 'EVENT_CANCELLED',
        auditSummary: `Cancelled "${existing.title}": ${body.statusReason}`,
        statusReason: body.statusReason,
        notificationKind: 'CANCELLED',
      });
      pushOutbox?.triggerFlush();
      return mapEventToDto(row);
    },

    async postponeEvent(actor, eventId, body) {
      const existing = await repo.findEventById(eventId);
      if (!existing || existing.deletedAt !== null) throw new NotFoundError('Event not found');
      assertEventManagerScope(actor, existing);

      const hasNewSchedule =
        body.startsAtIso !== undefined ||
        body.endsAtIso !== undefined ||
        body.startDate !== undefined ||
        body.endDate !== undefined ||
        body.startTime !== undefined ||
        body.endTime !== undefined ||
        body.isAllDay !== undefined;
      const schedule = hasNewSchedule
        ? resolveAndValidateEventSchedule({
            startsAtIso: body.startsAtIso,
            endsAtIso: body.endsAtIso,
            startDate: body.startDate,
            endDate: body.endDate,
            startTime: body.startTime,
            endTime: body.endTime,
            isAllDay: body.isAllDay ?? existing.isAllDay,
          })
        : undefined;

      const row = await repo.transitionEventStatus({
        eventId,
        actorUserId: actor.id,
        allowedFrom: ['PUBLISHED', 'POSTPONED'],
        nextStatus: 'POSTPONED',
        auditAction: 'EVENT_POSTPONED',
        auditSummary: `Postponed "${existing.title}": ${body.statusReason}`,
        statusReason: body.statusReason,
        ...(schedule ? { schedule } : {}),
        notificationKind: 'POSTPONED',
      });
      pushOutbox?.triggerFlush();
      return mapEventToDto(row);
    },

    async softDeleteEvent(actor, eventId) {
      const existing = await repo.findEventById(eventId);
      if (!existing || existing.deletedAt !== null) throw new NotFoundError('Event not found');
      const isCreatorDraft =
        existing.createdByUserId === actor.id && existing.workflowStatus === 'DRAFT';
      if (!isCreatorDraft) {
        assertEventManagerScope(actor, existing);
      }
      await repo.softDeleteEvent(eventId, actor.id);
    },
  };
}
