import { formatFileSizeLabel } from '../files/fileSniffer';
import type {
  AnnouncementAudienceLower,
  AnnouncementCategoryLower,
  AnnouncementDto,
  AnnouncementPriorityLower,
  AnnouncementRawRecord,
} from './announcements.types';

export function toDbCategory(
  val: AnnouncementCategoryLower
): 'ACADEMIC' | 'EXAM' | 'CAMPUS' | 'URGENT' {
  return val.toUpperCase() as 'ACADEMIC' | 'EXAM' | 'CAMPUS' | 'URGENT';
}

export function toDbPriority(
  val: AnnouncementPriorityLower
): 'NORMAL' | 'IMPORTANT' | 'URGENT' | 'HIGH' {
  return val.toUpperCase() as 'NORMAL' | 'IMPORTANT' | 'URGENT' | 'HIGH';
}

export function toDbAudience(val: AnnouncementAudienceLower): 'CLASS' | 'DEPARTMENT' | 'ALL' {
  return val.toUpperCase() as 'CLASS' | 'DEPARTMENT' | 'ALL';
}

export function mapAnnouncementToDto(row: AnnouncementRawRecord): AnnouncementDto {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category.toLowerCase() as AnnouncementCategoryLower,
    priority: row.priority.toLowerCase() as AnnouncementPriorityLower,
    audience: row.audience.toLowerCase() as AnnouncementAudienceLower,
    targetClassId: row.targetClassId,
    targetClassIds: row.targetClassIds,
    targetDepartmentId: row.targetDepartmentId,
    isPinned: row.isPinned,
    isUnread: !row.isReadByCaller,
    publishedAtIso: row.publishedAt.toISOString(),
    editedAtIso: row.editedAt ? row.editedAt.toISOString() : null,
    isEdited: row.editedAt !== null,
    ...(row.eventTitle ? { eventTitle: row.eventTitle } : {}),
    ...(row.registrationUrl ? { registrationUrl: row.registrationUrl } : {}),
    ...(row.registrationDeadline
      ? { registrationDeadlineIso: row.registrationDeadline.toISOString() }
      : {}),
    ...(row.eventStart ? { eventStartIso: row.eventStart.toISOString() } : {}),
    ...(row.eventEnd ? { eventEndIso: row.eventEnd.toISOString() } : {}),
    ...(row.venue ? { venue: row.venue } : {}),
    authorUserId: row.authorUserId,
    authorName: row.authorName,
    images: [...row.images]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((img) => ({
        id: img.id,
        fileId: img.fileId,
        url: `/api/v1/files/${img.fileId}/download`,
        width: img.width,
        height: img.height,
        mimeType: img.detectedMimeType,
        fileName: img.originalName,
        sizeBytes: img.sizeBytes,
        ...(img.altText ? { altText: img.altText } : {}),
      })),
    attachments: [...row.attachments]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((att) => ({
        id: att.id,
        fileId: att.fileId,
        downloadUrl: `/api/v1/files/${att.fileId}/download`,
        mimeType: att.detectedMimeType,
        fileName: att.originalName,
        sizeBytes: att.sizeBytes,
        sizeLabel: formatFileSizeLabel(att.sizeBytes),
      })),
  };
}
