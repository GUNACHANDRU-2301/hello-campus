import type { PrismaClient } from '@prisma/client';

import { notifyAnnouncementPublishedTx } from '../notifications/notifications.hooks';
import type {
  AnnouncementRawRecord,
  CreateAnnouncementTxInput,
  UpdateAnnouncementTxInput,
} from './announcements.types';

export const ANNOUNCEMENT_INCLUDE = {
  targetClass: { select: { departmentId: true } },
  authorUser: { select: { fullName: true } },
  images: {
    orderBy: { sortOrder: 'asc' as const },
    include: {
      file: {
        select: { originalName: true, detectedMimeType: true, sizeBytes: true },
      },
    },
  },
} as const;

export function mapRawAnnouncement(row: {
  id: string;
  title: string;
  body: string;
  category: 'ACADEMIC' | 'EXAM' | 'CAMPUS' | 'URGENT';
  priority: 'NORMAL' | 'IMPORTANT' | 'URGENT' | 'HIGH';
  audience: 'CLASS' | 'DEPARTMENT' | 'ALL';
  targetClassId: string | null;
  targetDepartmentId: string | null;
  isPinned: boolean;
  publishedAt: Date;
  editedAt: Date | null;
  deletedAt: Date | null;
  deletedByUserId: string | null;
  eventTitle: string | null;
  registrationUrl: string | null;
  registrationDeadline: Date | null;
  eventStart: Date | null;
  eventEnd: Date | null;
  venue: string | null;
  authorUserId: string;
  authorFacultyId: string | null;
  targetClass: { departmentId: string } | null;
  authorUser: { fullName: string };
  images: {
    id: string;
    fileId: string;
    width: number;
    height: number;
    altText: string | null;
    sortOrder: number;
    file: { originalName: string; detectedMimeType: string; sizeBytes: number };
  }[];
  reads?: { id: string }[];
}): AnnouncementRawRecord {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category,
    priority: row.priority,
    audience: row.audience,
    targetClassId: row.targetClassId,
    targetDepartmentId: row.targetDepartmentId,
    targetClassDepartmentId: row.targetClass?.departmentId ?? null,
    isPinned: row.isPinned,
    publishedAt: row.publishedAt,
    editedAt: row.editedAt,
    deletedAt: row.deletedAt,
    deletedByUserId: row.deletedByUserId,
    eventTitle: row.eventTitle,
    registrationUrl: row.registrationUrl,
    registrationDeadline: row.registrationDeadline,
    eventStart: row.eventStart,
    eventEnd: row.eventEnd,
    venue: row.venue,
    authorUserId: row.authorUserId,
    authorFacultyId: row.authorFacultyId,
    authorName: row.authorUser.fullName,
    isReadByCaller: (row.reads?.length ?? 0) > 0,
    images: row.images.map((img) => ({
      id: img.id,
      fileId: img.fileId,
      width: img.width,
      height: img.height,
      altText: img.altText,
      sortOrder: img.sortOrder,
      originalName: img.file.originalName,
      detectedMimeType: img.file.detectedMimeType,
      sizeBytes: img.file.sizeBytes,
    })),
  };
}

const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

export async function createAnnouncementTx(
  prisma: PrismaClient,
  input: CreateAnnouncementTxInput
): Promise<AnnouncementRawRecord> {
  return prisma.$transaction(async (tx) => {
    const fileIds: {
      fileId: string;
      width: number;
      height: number;
      altText: string | null;
      sortOrder: number;
    }[] = [];
    for (const img of input.images) {
      const stored = await tx.storedFile.create({
        data: {
          storageProvider: img.storageProvider,
          storageKey: img.storageKey,
          originalName: img.originalName,
          detectedMimeType: img.detectedMimeType,
          extension: img.extension,
          sizeBytes: img.sizeBytes,
          sha256: img.sha256,
          uploadedByUserId: input.authorUserId,
        },
      });
      fileIds.push({
        fileId: stored.id,
        width: img.width,
        height: img.height,
        altText: img.altText,
        sortOrder: img.sortOrder,
      });
    }

    const created = await tx.announcement.create({
      data: {
        title: input.title,
        body: input.body,
        category: input.category,
        priority: input.priority,
        audience: input.audience,
        targetClassId: input.targetClassId,
        targetDepartmentId: input.targetDepartmentId,
        isPinned: input.isPinned,
        publishedAt: input.publishedAt,
        eventTitle: input.eventTitle,
        registrationUrl: input.registrationUrl,
        registrationDeadline: input.registrationDeadline,
        eventStart: input.eventStart,
        eventEnd: input.eventEnd,
        venue: input.venue,
        authorUserId: input.authorUserId,
        authorFacultyId: input.authorFacultyId,
        images: fileIds.length > 0 ? { create: fileIds } : undefined,
      },
      include: {
        ...ANNOUNCEMENT_INCLUDE,
        reads: { where: { userId: input.authorUserId }, select: { id: true } },
      },
    });

    await tx.announcementAuditLog.create({
      data: {
        announcementId: created.id,
        actorUserId: input.authorUserId,
        action: 'ANNOUNCEMENT_CREATED',
        summary: `Created ${input.audience} announcement "${input.title.slice(0, 80)}"`,
        metadata: input.auditMetadata,
      },
    });

    await notifyAnnouncementPublishedTx(tx, created);

    return mapRawAnnouncement(created);
  }, TX_OPTIONS);
}

export async function updateAnnouncementTx(
  prisma: PrismaClient,
  input: UpdateAnnouncementTxInput
): Promise<AnnouncementRawRecord> {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.announcement.update({
      where: { id: input.announcementId },
      data: { ...input.data, editedAt: input.editedAt },
      include: {
        ...ANNOUNCEMENT_INCLUDE,
        reads: { where: { userId: input.actorUserId }, select: { id: true } },
      },
    });

    await tx.announcementAuditLog.create({
      data: {
        announcementId: updated.id,
        actorUserId: input.actorUserId,
        action: 'ANNOUNCEMENT_UPDATED',
        summary: `Edited fields: ${input.changedFields.join(', ')}`,
        metadata: { changedFields: [...input.changedFields] },
      },
    });

    return mapRawAnnouncement(updated);
  }, TX_OPTIONS);
}

export async function softDeleteAnnouncementTx(
  prisma: PrismaClient,
  opts: { readonly announcementId: string; readonly actorUserId: string; readonly deletedAt: Date }
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.announcement.update({
      where: { id: opts.announcementId },
      data: { deletedAt: opts.deletedAt, deletedByUserId: opts.actorUserId },
    });

    await tx.announcementAuditLog.create({
      data: {
        announcementId: opts.announcementId,
        actorUserId: opts.actorUserId,
        action: 'ANNOUNCEMENT_SOFT_DELETED',
        summary: 'Soft-deleted announcement',
        metadata: { deletedAtIso: opts.deletedAt.toISOString() },
      },
    });
  }, TX_OPTIONS);
}
