import type { PrismaClient } from '@prisma/client';

import { notifyAnnouncementPublishedTx } from '../notifications/notifications.hooks';
import { ANNOUNCEMENT_INCLUDE, mapRawAnnouncement } from './announcements.rowMapper';
import type {
  AnnouncementRawRecord,
  CreateAnnouncementTxInput,
  UpdateAnnouncementTxInput,
} from './announcements.types';

export { ANNOUNCEMENT_INCLUDE, mapRawAnnouncement };

const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

export async function createAnnouncementTx(
  prisma: PrismaClient,
  input: CreateAnnouncementTxInput
): Promise<AnnouncementRawRecord> {
  return prisma.$transaction(async (tx) => {
    const imageFileInputs: {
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
      imageFileInputs.push({
        fileId: stored.id,
        width: img.width,
        height: img.height,
        altText: img.altText,
        sortOrder: img.sortOrder,
      });
    }

    const attachmentFileInputs: { fileId: string; sortOrder: number }[] = [];
    for (const att of input.attachments) {
      const stored = await tx.storedFile.create({
        data: {
          storageProvider: att.storageProvider,
          storageKey: att.storageKey,
          originalName: att.originalName,
          detectedMimeType: att.detectedMimeType,
          extension: att.extension,
          sizeBytes: att.sizeBytes,
          sha256: att.sha256,
          uploadedByUserId: input.authorUserId,
        },
      });
      attachmentFileInputs.push({ fileId: stored.id, sortOrder: att.sortOrder });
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
        images: imageFileInputs.length > 0 ? { create: imageFileInputs } : undefined,
        attachments:
          attachmentFileInputs.length > 0 ? { create: attachmentFileInputs } : undefined,
        targetClasses:
          input.targetClassIds.length > 0
            ? { create: input.targetClassIds.map((classId) => ({ classId })) }
            : undefined,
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

    await notifyAnnouncementPublishedTx(tx, {
      ...created,
      targetClassIds: input.targetClassIds,
    });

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
