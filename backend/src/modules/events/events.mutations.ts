import type { EventCategory, EventVisibility, EventWorkflowStatus, Prisma, PrismaClient } from '@prisma/client';

import { ConflictError, NotFoundError } from '../../errors/AppError';
import { acquireSortedAdvisoryXactLocks } from '../../lib/pgAdvisoryLock';
import {
  cleanupRevokedEventNotificationsTx,
  type EventNotificationLifecycleKind,
  notifyEventLifecycleTx,
} from '../notifications/notifications.eventHooks';
import type { EventRawRecord, UploadedEventFileInput } from './events.types';

export const EVENT_INCLUDE = {
  organizingDepartment: { select: { name: true } },
  targetDepartment: { select: { name: true } },
  posterFile: {
    select: { id: true, originalName: true, detectedMimeType: true, sizeBytes: true },
  },
  createdByUser: { select: { fullName: true } },
  targetClasses: {
    select: {
      classId: true,
      classSection: { select: { departmentId: true } },
    },
  },
  attachments: {
    orderBy: { sortOrder: 'asc' as const },
    include: {
      file: {
        select: { id: true, originalName: true, detectedMimeType: true, sizeBytes: true },
      },
    },
  },
} satisfies Prisma.CampusEventInclude;

type EventIncludeRow = Prisma.CampusEventGetPayload<{ include: typeof EVENT_INCLUDE }>;

export function mapRawEventRow(row: EventIncludeRow): EventRawRecord {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    venue: row.venue,
    organizingDepartmentId: row.organizingDepartmentId,
    organizingDepartmentName: row.organizingDepartment?.name ?? null,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    isAllDay: row.isAllDay,
    isMultiDay: row.isMultiDay,
    registrationUrl: row.registrationUrl,
    workflowStatus: row.workflowStatus,
    statusReason: row.statusReason,
    publishedAt: row.publishedAt,
    publishedByUserId: row.publishedByUserId,
    visibility: row.visibility,
    targetDepartmentId: row.targetDepartmentId,
    targetDepartmentName: row.targetDepartment?.name ?? null,
    targetClassIds: row.targetClasses.map((tc) => tc.classId),
    targetClassDepartmentIds: [
      ...new Set(row.targetClasses.map((tc) => tc.classSection.departmentId)),
    ],
    posterFileId: row.posterFileId,
    posterFile: row.posterFile,
    attachments: row.attachments.map((att) => ({
      id: att.id,
      fileId: att.fileId,
      sortOrder: att.sortOrder,
      originalName: att.file.originalName,
      detectedMimeType: att.file.detectedMimeType,
      sizeBytes: att.file.sizeBytes,
    })),
    createdByUserId: row.createdByUserId,
    createdByName: row.createdByUser.fullName,
    reviewedByUserId: row.reviewedByUserId,
    reviewedAt: row.reviewedAt,
    version: row.version,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface CreateEventTxInput {
  readonly title: string;
  readonly description: string;
  readonly category: EventCategory;
  readonly venue: string;
  readonly organizingDepartmentId: string | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly isAllDay: boolean;
  readonly isMultiDay: boolean;
  readonly registrationUrl: string | null;
  readonly workflowStatus: EventWorkflowStatus;
  readonly visibility: EventVisibility;
  readonly targetDepartmentId: string | null;
  readonly targetClassIds: readonly string[];
  readonly createdByUserId: string;
  readonly poster: UploadedEventFileInput | null;
  readonly attachments: readonly UploadedEventFileInput[];
}

const EVENT_TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const;

export async function createEventTx(
  prisma: PrismaClient,
  input: CreateEventTxInput
): Promise<EventRawRecord> {
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    let posterFileId: string | null = null;
    if (input.poster) {
      const savedPoster = await tx.storedFile.create({
        data: { ...input.poster, uploadedByUserId: input.createdByUserId },
      });
      posterFileId = savedPoster.id;
    }

    const attachmentFileIds: string[] = [];
    for (const att of input.attachments) {
      const savedAtt = await tx.storedFile.create({
        data: { ...att, uploadedByUserId: input.createdByUserId },
      });
      attachmentFileIds.push(savedAtt.id);
    }

    const isPublished = input.workflowStatus === 'PUBLISHED';
    const isSubmitted = input.workflowStatus === 'PENDING_APPROVAL';
    const created = await tx.campusEvent.create({
      data: {
        title: input.title,
        description: input.description,
        category: input.category,
        venue: input.venue,
        organizingDepartmentId: input.organizingDepartmentId,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        isAllDay: input.isAllDay,
        isMultiDay: input.isMultiDay,
        registrationUrl: input.registrationUrl,
        workflowStatus: input.workflowStatus,
        publishedAt: isPublished ? now : null,
        publishedByUserId: isPublished ? input.createdByUserId : null,
        visibility: input.visibility,
        targetDepartmentId: input.targetDepartmentId,
        posterFileId,
        createdByUserId: input.createdByUserId,
        ...(input.targetClassIds.length > 0
          ? { targetClasses: { create: input.targetClassIds.map((classId) => ({ classId })) } }
          : {}),
        ...(attachmentFileIds.length > 0
          ? {
              attachments: {
                create: attachmentFileIds.map((fileId, sortOrder) => ({ fileId, sortOrder })),
              },
            }
          : {}),
      },
      include: EVENT_INCLUDE,
    });

    const mapped = mapRawEventRow(created);
    await tx.eventAuditLog.create({
      data: {
        eventId: mapped.id,
        actorUserId: input.createdByUserId,
        action: isPublished
          ? 'EVENT_PUBLISHED'
          : isSubmitted
            ? 'EVENT_SUBMITTED_FOR_APPROVAL'
            : 'EVENT_CREATED_DRAFT',
        summary: `Created ${mapped.workflowStatus.toLowerCase()} event "${mapped.title}"`,
        metadata: {
          visibility: mapped.visibility,
          category: mapped.category,
          isMultiDay: mapped.isMultiDay,
        },
      },
    });

    if (isPublished || isSubmitted) {
      await notifyEventLifecycleTx(
        tx,
        isPublished ? 'PUBLISHED' : 'SUBMITTED',
        input.createdByUserId,
        mapped
      );
    }

    return mapped;
  }, EVENT_TX_OPTIONS);
}

export interface UpdateEventTxInput {
  readonly eventId: string;
  readonly actorUserId: string;
  readonly data: {
    readonly title?: string;
    readonly description?: string;
    readonly category?: EventCategory;
    readonly venue?: string;
    readonly organizingDepartmentId?: string | null;
    readonly startsAt?: Date;
    readonly endsAt?: Date;
    readonly isAllDay?: boolean;
    readonly isMultiDay?: boolean;
    readonly registrationUrl?: string | null;
    readonly visibility?: EventVisibility;
    readonly targetDepartmentId?: string | null;
  };
  readonly replaceTargetClassIds?: readonly string[];
  readonly removePoster?: boolean;
  readonly newPoster?: UploadedEventFileInput | null;
  readonly removeAttachmentIds?: readonly string[];
  readonly newAttachments?: readonly UploadedEventFileInput[];
  readonly notifyUpdated: boolean;
}

export async function updateEventTx(
  prisma: PrismaClient,
  input: UpdateEventTxInput
): Promise<EventRawRecord> {
  return prisma.$transaction(async (tx) => {
    await acquireSortedAdvisoryXactLocks(tx, [`event:lifecycle:${input.eventId}`]);
    const existing = await tx.campusEvent.findUnique({
      where: { id: input.eventId },
      select: { id: true, deletedAt: true, workflowStatus: true },
    });
    if (!existing || existing.deletedAt !== null) {
      throw new NotFoundError('Event not found');
    }
    if (existing.workflowStatus === 'CANCELLED') {
      throw new ConflictError('Cancelled events cannot be edited');
    }

    let nextPosterFileId: string | null | undefined;
    if (input.newPoster) {
      const saved = await tx.storedFile.create({
        data: { ...input.newPoster, uploadedByUserId: input.actorUserId },
      });
      nextPosterFileId = saved.id;
    } else if (input.removePoster) {
      nextPosterFileId = null;
    }

    if (input.replaceTargetClassIds !== undefined) {
      await tx.eventTargetClass.deleteMany({ where: { eventId: input.eventId } });
      if (input.replaceTargetClassIds.length > 0) {
        await tx.eventTargetClass.createMany({
          data: input.replaceTargetClassIds.map((classId) => ({ eventId: input.eventId, classId })),
          skipDuplicates: true,
        });
      }
    }

    if (input.removeAttachmentIds && input.removeAttachmentIds.length > 0) {
      await tx.eventAttachment.deleteMany({
        where: { eventId: input.eventId, id: { in: [...input.removeAttachmentIds] } },
      });
    }
    if (input.newAttachments && input.newAttachments.length > 0) {
      const currentCount = await tx.eventAttachment.count({ where: { eventId: input.eventId } });
      for (let i = 0; i < input.newAttachments.length; i += 1) {
        const savedAtt = await tx.storedFile.create({
          data: { ...input.newAttachments[i]!, uploadedByUserId: input.actorUserId },
        });
        await tx.eventAttachment.create({
          data: { eventId: input.eventId, fileId: savedAtt.id, sortOrder: currentCount + i },
        });
      }
    }

    const updated = await tx.campusEvent.update({
      where: { id: input.eventId },
      data: {
        ...input.data,
        ...(nextPosterFileId !== undefined ? { posterFileId: nextPosterFileId } : {}),
        version: { increment: 1 },
      },
      include: EVENT_INCLUDE,
    });
    const mapped = mapRawEventRow(updated);

    await tx.eventAuditLog.create({
      data: {
        eventId: mapped.id,
        actorUserId: input.actorUserId,
        action: 'EVENT_UPDATED',
        summary: `Updated event "${mapped.title}"`,
        metadata: { visibility: mapped.visibility, workflowStatus: mapped.workflowStatus },
      },
    });

    if (input.notifyUpdated && (mapped.workflowStatus === 'PUBLISHED' || mapped.workflowStatus === 'POSTPONED')) {
      await notifyEventLifecycleTx(tx, 'UPDATED', input.actorUserId, mapped);
    }
    return mapped;
  }, EVENT_TX_OPTIONS);
}

export interface TransitionEventTxInput {
  readonly eventId: string;
  readonly actorUserId: string;
  readonly allowedFrom: readonly EventWorkflowStatus[];
  readonly nextStatus: EventWorkflowStatus;
  readonly auditAction: string;
  readonly auditSummary: string;
  readonly statusReason?: string | null;
  readonly schedule?: {
    readonly startsAt: Date;
    readonly endsAt: Date;
    readonly isAllDay: boolean;
    readonly isMultiDay: boolean;
  };
  readonly setPublished?: boolean;
  readonly setReviewed?: boolean;
  readonly notificationKind?: EventNotificationLifecycleKind;
  readonly alsoNotifyAudiencePublished?: boolean;
}

export async function transitionEventStatusTx(
  prisma: PrismaClient,
  input: TransitionEventTxInput
): Promise<EventRawRecord> {
  return prisma.$transaction(async (tx) => {
    await acquireSortedAdvisoryXactLocks(tx, [`event:lifecycle:${input.eventId}`]);
    const now = new Date();
    const claimed = await tx.campusEvent.updateMany({
      where: {
        id: input.eventId,
        deletedAt: null,
        workflowStatus: { in: [...input.allowedFrom] },
      },
      data: {
        workflowStatus: input.nextStatus,
        ...(input.statusReason !== undefined ? { statusReason: input.statusReason } : {}),
        ...(input.schedule
          ? {
              startsAt: input.schedule.startsAt,
              endsAt: input.schedule.endsAt,
              isAllDay: input.schedule.isAllDay,
              isMultiDay: input.schedule.isMultiDay,
            }
          : {}),
        ...(input.setPublished ? { publishedAt: now, publishedByUserId: input.actorUserId } : {}),
        ...(input.setReviewed ? { reviewedAt: now, reviewedByUserId: input.actorUserId } : {}),
        version: { increment: 1 },
      },
    });

    if (claimed.count !== 1) {
      const current = await tx.campusEvent.findUnique({
        where: { id: input.eventId },
        select: { deletedAt: true, workflowStatus: true },
      });
      if (!current || current.deletedAt !== null) {
        throw new NotFoundError('Event not found');
      }
      throw new ConflictError(
        `Cannot perform transition from current status ${current.workflowStatus}`
      );
    }

    const row = await tx.campusEvent.findUniqueOrThrow({
      where: { id: input.eventId },
      include: EVENT_INCLUDE,
    });
    const mapped = mapRawEventRow(row);

    await tx.eventAuditLog.create({
      data: {
        eventId: mapped.id,
        actorUserId: input.actorUserId,
        action: input.auditAction,
        summary: input.auditSummary,
        metadata: {
          fromAllowed: input.allowedFrom,
          to: input.nextStatus,
          ...(input.statusReason ? { statusReason: input.statusReason } : {}),
        },
      },
    });

    if (input.notificationKind) {
      await notifyEventLifecycleTx(tx, input.notificationKind, input.actorUserId, mapped);
    }
    if (input.alsoNotifyAudiencePublished) {
      await notifyEventLifecycleTx(tx, 'PUBLISHED', input.actorUserId, mapped);
    }
    return mapped;
  }, EVENT_TX_OPTIONS);
}

export async function softDeleteEventTx(
  prisma: PrismaClient,
  eventId: string,
  actorUserId: string
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await acquireSortedAdvisoryXactLocks(tx, [`event:lifecycle:${eventId}`]);
    const claimed = await tx.campusEvent.updateMany({
      where: { id: eventId, deletedAt: null },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    if (claimed.count !== 1) throw new NotFoundError('Event not found');
    await Promise.all([
      cleanupRevokedEventNotificationsTx(tx, eventId, []),
      tx.eventAuditLog.create({
        data: {
          eventId,
          actorUserId,
          action: 'EVENT_DELETED',
          summary: 'Soft-deleted campus event',
        },
      }),
    ]);
  }, EVENT_TX_OPTIONS);
}
