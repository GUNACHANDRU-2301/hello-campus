import { ForbiddenError, NotFoundError } from '../../errors/AppError';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  MAX_ANNOUNCEMENT_ATTACHMENT_BYTES,
  validateAnnouncementAttachmentsBatch,
} from '../files/announcementAttachmentValidator';
import {
  MAX_ANNOUNCEMENT_IMAGE_BYTES,
  validateAnnouncementImagesBatch,
} from '../files/imageValidator';
import type { StorageProvider } from '../files/storage.interface';
import type { PushOutboxService } from '../notifications/pushOutbox.service';
import {
  assertCanModifyAnnouncement,
  buildCreateAuditSummary,
  computeAnnouncementPatchDiff,
  resolveAndValidateEventFields,
} from './announcements.helpers';
import {
  mapAnnouncementToDto,
  toDbAudience,
  toDbCategory,
  toDbPriority,
} from './announcements.mappers';
import type { AnnouncementsRepository } from './announcements.repository';
import type {
  CreateAnnouncementBody,
  ListAnnouncementsQuery,
  UpdateAnnouncementBody,
} from './announcements.schema';
import {
  hasAnnouncementReadVisibility,
  resolveAnnouncementCreateTargets,
  resolveAnnouncementViewerContext,
} from './announcements.scope';
import type {
  AnnouncementDto,
  UploadedAnnouncementAttachmentInput,
  UploadedAnnouncementImageInput,
} from './announcements.types';

export interface AnnouncementsService {
  listAnnouncements(
    actor: AuthenticatedUser,
    query: ListAnnouncementsQuery
  ): Promise<readonly AnnouncementDto[]>;
  getAnnouncementById(actor: AuthenticatedUser, announcementId: string): Promise<AnnouncementDto>;
  createAnnouncement(
    actor: AuthenticatedUser,
    body: CreateAnnouncementBody,
    files: readonly { readonly buffer: Buffer; readonly originalname: string }[],
    attachments?: readonly { readonly buffer: Buffer; readonly originalname: string }[]
  ): Promise<AnnouncementDto>;
  updateAnnouncement(
    actor: AuthenticatedUser,
    announcementId: string,
    body: UpdateAnnouncementBody
  ): Promise<AnnouncementDto>;
  softDeleteAnnouncement(actor: AuthenticatedUser, announcementId: string): Promise<void>;
  markAsRead(actor: AuthenticatedUser, announcementId: string): Promise<void>;
}

/** Coordinates announcement CRUD, read visibility, edited indicator, and soft deletion. */
export function createAnnouncementsService(
  repo: AnnouncementsRepository,
  storage: StorageProvider,
  pushOutbox?: Pick<PushOutboxService, 'triggerFlush'>
): AnnouncementsService {
  return {
    async listAnnouncements(actor, query) {
      const ctx = await resolveAnnouncementViewerContext(repo, actor);
      const rows = await repo.listVisibleAnnouncements(ctx);
      const search = query.search?.toLowerCase();
      return rows.map(mapAnnouncementToDto).filter((item) => {
        if (query.category && item.category !== query.category) return false;
        if (query.priority && item.priority !== query.priority) return false;
        if (query.unreadOnly === true && !item.isUnread) return false;
        if (query.pinnedOnly === true && !item.isPinned) return false;
        if (search) {
          const hay = `${item.title}\n${item.body}\n${item.eventTitle ?? ''}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });
    },

    async getAnnouncementById(actor, announcementId) {
      const [row, ctx] = await Promise.all([
        repo.findAnnouncementById(announcementId, actor.id),
        resolveAnnouncementViewerContext(repo, actor),
      ]);
      if (!row || row.deletedAt !== null) throw new NotFoundError('Announcement not found');
      if (!hasAnnouncementReadVisibility(actor, row, ctx)) {
        throw new ForbiddenError('You do not have access to this announcement');
      }
      return mapAnnouncementToDto(row);
    },

    async createAnnouncement(actor, body, files, attachmentFiles = []) {
      const targets = await resolveAnnouncementCreateTargets(repo, actor, body);
      const eventFields = resolveAndValidateEventFields(body);
      const validatedImages = validateAnnouncementImagesBatch(files, MAX_ANNOUNCEMENT_IMAGE_BYTES);
      const validatedAttachments = validateAnnouncementAttachmentsBatch(
        attachmentFiles,
        MAX_ANNOUNCEMENT_ATTACHMENT_BYTES
      );

      const savedHandles: UploadedAnnouncementImageInput[] = [];
      const savedAttachmentHandles: UploadedAnnouncementAttachmentInput[] = [];
      try {
        for (let i = 0; i < files.length; i += 1) {
          const meta = validatedImages[i]!;
          const handle = await storage.save(files[i]!.buffer, meta.extension);
          savedHandles.push({
            storageProvider: handle.storageProvider,
            storageKey: handle.storageKey,
            originalName: meta.sanitizedOriginalName,
            detectedMimeType: meta.detectedMimeType,
            extension: meta.extension,
            sizeBytes: meta.sizeBytes,
            sha256: handle.sha256,
            width: meta.width,
            height: meta.height,
            altText: body.imageAltTexts?.[i] ?? null,
            sortOrder: i,
          });
        }

        for (let i = 0; i < attachmentFiles.length; i += 1) {
          const meta = validatedAttachments[i]!;
          const handle = await storage.save(attachmentFiles[i]!.buffer, meta.extension);
          savedAttachmentHandles.push({
            storageProvider: handle.storageProvider,
            storageKey: handle.storageKey,
            originalName: meta.sanitizedOriginalName,
            detectedMimeType: meta.detectedMimeType,
            extension: meta.extension,
            sizeBytes: meta.sizeBytes,
            sha256: handle.sha256,
            sortOrder: i,
          });
        }

        const created = await repo.createInTransaction({
          title: body.title,
          body: body.body,
          category: toDbCategory(body.category),
          priority: toDbPriority(body.priority),
          audience: toDbAudience(body.audience),
          targetClassId: targets.targetClassId,
          targetClassIds: targets.targetClassIds,
          targetDepartmentId: targets.targetDepartmentId,
          isPinned: body.isPinned,
          publishedAt: body.publishedAtIso ? new Date(body.publishedAtIso) : new Date(),
          eventTitle: eventFields.eventTitle,
          registrationUrl: eventFields.registrationUrl,
          registrationDeadline: eventFields.registrationDeadline,
          eventStart: eventFields.eventStart,
          eventEnd: eventFields.eventEnd,
          venue: eventFields.venue,
          authorUserId: actor.id,
          authorFacultyId: targets.authorFacultyId,
          images: savedHandles,
          attachments: savedAttachmentHandles,
          auditMetadata: {
            audience: body.audience,
            imageCount: savedHandles.length,
            attachmentCount: savedAttachmentHandles.length,
            targetClassIds: [...targets.targetClassIds],
            summary: buildCreateAuditSummary(body),
          },
        });
        pushOutbox?.triggerFlush();
        return mapAnnouncementToDto(created);
      } catch (err) {
        await Promise.all([
          ...savedHandles.map((img) => storage.delete(img.storageKey)),
          ...savedAttachmentHandles.map((att) => storage.delete(att.storageKey)),
        ]);
        throw err;
      }
    },

    async updateAnnouncement(actor, announcementId, body) {
      const existing = await repo.findAnnouncementById(announcementId, actor.id);
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundError('Announcement not found');
      }
      assertCanModifyAnnouncement(actor, existing);

      const { changedFields, data } = computeAnnouncementPatchDiff(existing, body);
      if (changedFields.length === 0) {
        return mapAnnouncementToDto(existing);
      }

      const updated = await repo.updateInTransaction({
        announcementId: existing.id,
        actorUserId: actor.id,
        editedAt: new Date(),
        data,
        changedFields,
      });
      return mapAnnouncementToDto(updated);
    },

    async softDeleteAnnouncement(actor, announcementId) {
      const existing = await repo.findAnnouncementById(announcementId, actor.id);
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundError('Announcement not found');
      }
      assertCanModifyAnnouncement(actor, existing);
      await repo.softDeleteInTransaction({
        announcementId: existing.id,
        actorUserId: actor.id,
        deletedAt: new Date(),
      });
    },

    async markAsRead(actor, announcementId) {
      const [row, ctx] = await Promise.all([
        repo.findAnnouncementById(announcementId, actor.id),
        resolveAnnouncementViewerContext(repo, actor),
      ]);
      if (!row || row.deletedAt !== null) throw new NotFoundError('Announcement not found');
      if (!hasAnnouncementReadVisibility(actor, row, ctx)) {
        throw new ForbiddenError('You do not have access to this announcement');
      }
      await repo.markAnnouncementRead(row.id, actor.id);
    },
  };
}
