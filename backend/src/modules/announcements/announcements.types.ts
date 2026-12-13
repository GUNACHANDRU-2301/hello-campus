import type { Prisma } from '@prisma/client';

export type AnnouncementAudienceLower = 'class' | 'department' | 'all';
export type AnnouncementCategoryLower = 'academic' | 'exam' | 'campus' | 'urgent';
export type AnnouncementPriorityLower = 'normal' | 'important' | 'urgent' | 'high';

export interface AnnouncementImageDto {
  readonly id: string;
  readonly fileId: string;
  readonly url: string;
  readonly width: number;
  readonly height: number;
  readonly mimeType: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly altText?: string;
}

export interface AnnouncementAttachmentDto {
  readonly id: string;
  readonly fileId: string;
  readonly downloadUrl: string;
  readonly mimeType: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly sizeLabel: string;
}

export interface AnnouncementDto {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly category: AnnouncementCategoryLower;
  readonly priority: AnnouncementPriorityLower;
  readonly audience: AnnouncementAudienceLower;
  readonly targetClassId: string | null;
  readonly targetClassIds: readonly string[];
  readonly targetDepartmentId: string | null;
  readonly isPinned: boolean;
  readonly isUnread: boolean;
  readonly publishedAtIso: string;
  readonly editedAtIso: string | null;
  readonly isEdited: boolean;
  readonly eventTitle?: string;
  readonly registrationUrl?: string;
  readonly registrationDeadlineIso?: string;
  readonly eventStartIso?: string;
  readonly eventEndIso?: string;
  readonly venue?: string;
  readonly authorUserId: string;
  readonly authorName: string;
  readonly images: readonly AnnouncementImageDto[];
  readonly attachments: readonly AnnouncementAttachmentDto[];
}

export interface AnnouncementRawRecord {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly category: 'ACADEMIC' | 'EXAM' | 'CAMPUS' | 'URGENT';
  readonly priority: 'NORMAL' | 'IMPORTANT' | 'URGENT' | 'HIGH';
  readonly audience: 'CLASS' | 'DEPARTMENT' | 'ALL';
  readonly targetClassId: string | null;
  readonly targetClassIds: readonly string[];
  readonly targetDepartmentId: string | null;
  readonly targetClassDepartmentId: string | null;
  readonly targetClassDepartmentIds: readonly string[];
  readonly isPinned: boolean;
  readonly publishedAt: Date;
  readonly editedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly deletedByUserId: string | null;
  readonly eventTitle: string | null;
  readonly registrationUrl: string | null;
  readonly registrationDeadline: Date | null;
  readonly eventStart: Date | null;
  readonly eventEnd: Date | null;
  readonly venue: string | null;
  readonly authorUserId: string;
  readonly authorFacultyId: string | null;
  readonly authorName: string;
  readonly isReadByCaller: boolean;
  readonly images: readonly {
    readonly id: string;
    readonly fileId: string;
    readonly width: number;
    readonly height: number;
    readonly altText: string | null;
    readonly sortOrder: number;
    readonly originalName: string;
    readonly detectedMimeType: string;
    readonly sizeBytes: number;
  }[];
  readonly attachments: readonly {
    readonly id: string;
    readonly fileId: string;
    readonly sortOrder: number;
    readonly originalName: string;
    readonly detectedMimeType: string;
    readonly sizeBytes: number;
  }[];
}

export interface UploadedAnnouncementAttachmentInput {
  readonly storageProvider: string;
  readonly storageKey: string;
  readonly originalName: string;
  readonly detectedMimeType: string;
  readonly extension: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly sortOrder: number;
}

export interface UploadedAnnouncementImageInput {
  readonly storageProvider: string;
  readonly storageKey: string;
  readonly originalName: string;
  readonly detectedMimeType: string;
  readonly extension: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly width: number;
  readonly height: number;
  readonly altText: string | null;
  readonly sortOrder: number;
}

export interface CreateAnnouncementTxInput {
  readonly title: string;
  readonly body: string;
  readonly category: 'ACADEMIC' | 'EXAM' | 'CAMPUS' | 'URGENT';
  readonly priority: 'NORMAL' | 'IMPORTANT' | 'URGENT' | 'HIGH';
  readonly audience: 'CLASS' | 'DEPARTMENT' | 'ALL';
  readonly targetClassId: string | null;
  readonly targetClassIds: readonly string[];
  readonly targetDepartmentId: string | null;
  readonly isPinned: boolean;
  readonly publishedAt: Date;
  readonly eventTitle: string | null;
  readonly registrationUrl: string | null;
  readonly registrationDeadline: Date | null;
  readonly eventStart: Date | null;
  readonly eventEnd: Date | null;
  readonly venue: string | null;
  readonly authorUserId: string;
  readonly authorFacultyId: string | null;
  readonly images: readonly UploadedAnnouncementImageInput[];
  readonly attachments: readonly UploadedAnnouncementAttachmentInput[];
  readonly auditMetadata: Prisma.InputJsonValue;
}

export interface UpdateAnnouncementTxInput {
  readonly announcementId: string;
  readonly actorUserId: string;
  readonly editedAt: Date;
  readonly data: {
    readonly title?: string;
    readonly body?: string;
    readonly category?: 'ACADEMIC' | 'EXAM' | 'CAMPUS' | 'URGENT';
    readonly priority?: 'NORMAL' | 'IMPORTANT' | 'URGENT' | 'HIGH';
    readonly isPinned?: boolean;
    readonly eventTitle?: string | null;
    readonly registrationUrl?: string | null;
    readonly registrationDeadline?: Date | null;
    readonly eventStart?: Date | null;
    readonly eventEnd?: Date | null;
    readonly venue?: string | null;
  };
  readonly changedFields: readonly string[];
}
