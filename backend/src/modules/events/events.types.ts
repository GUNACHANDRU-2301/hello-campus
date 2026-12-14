export type EventWorkflowStatusLower =
  | 'draft'
  | 'pending_approval'
  | 'published'
  | 'cancelled'
  | 'postponed';

export type EventLiveStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'UPCOMING'
  | 'HAPPENING_NOW'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'POSTPONED';

export type EventCategoryLower =
  | 'academic'
  | 'cultural'
  | 'sports'
  | 'workshop'
  | 'seminar'
  | 'club'
  | 'placement'
  | 'campus';

export type EventVisibilityLower = 'college' | 'department' | 'class';

export interface EventPosterDto {
  readonly fileId: string;
  readonly url: string;
  readonly mimeType: string;
  readonly fileName: string;
  readonly sizeBytes: number;
}

export interface EventAttachmentDto {
  readonly id: string;
  readonly fileId: string;
  readonly downloadUrl: string;
  readonly mimeType: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly sizeLabel: string;
}

export interface EventDto {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: EventCategoryLower;
  readonly venue: string;
  readonly organizingDepartmentId: string | null;
  readonly organizingDepartmentName: string | null;
  readonly startsAtIso: string;
  readonly endsAtIso: string;
  readonly isAllDay: boolean;
  readonly isMultiDay: boolean;
  readonly registrationUrl: string | null;
  readonly workflowStatus: EventWorkflowStatusLower;
  readonly liveStatus: EventLiveStatus;
  readonly statusReason: string | null;
  readonly visibility: EventVisibilityLower;
  readonly targetDepartmentId: string | null;
  readonly targetDepartmentName: string | null;
  readonly targetClassIds: readonly string[];
  readonly poster: EventPosterDto | null;
  readonly attachments: readonly EventAttachmentDto[];
  readonly createdByUserId: string;
  readonly createdByName: string;
  readonly publishedAtIso: string | null;
  readonly reviewedAtIso: string | null;
  readonly version: number;
  readonly createdAtIso: string;
  readonly updatedAtIso: string;
}

export interface EventAuditEntryDto {
  readonly id: string;
  readonly action: string;
  readonly summary: string;
  readonly actorUserId: string | null;
  readonly actorName: string | null;
  readonly metadata: unknown;
  readonly createdAtIso: string;
}

export interface EventRawRecord {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category:
    | 'ACADEMIC'
    | 'CULTURAL'
    | 'SPORTS'
    | 'WORKSHOP'
    | 'SEMINAR'
    | 'CLUB'
    | 'PLACEMENT'
    | 'CAMPUS';
  readonly venue: string;
  readonly organizingDepartmentId: string | null;
  readonly organizingDepartmentName: string | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly isAllDay: boolean;
  readonly isMultiDay: boolean;
  readonly registrationUrl: string | null;
  readonly workflowStatus: 'DRAFT' | 'PENDING_APPROVAL' | 'PUBLISHED' | 'CANCELLED' | 'POSTPONED';
  readonly statusReason: string | null;
  readonly publishedAt: Date | null;
  readonly publishedByUserId: string | null;
  readonly visibility: 'COLLEGE' | 'DEPARTMENT' | 'CLASS';
  readonly targetDepartmentId: string | null;
  readonly targetDepartmentName: string | null;
  readonly targetClassIds: readonly string[];
  readonly targetClassDepartmentIds: readonly string[];
  readonly posterFileId: string | null;
  readonly posterFile: {
    readonly id: string;
    readonly originalName: string;
    readonly detectedMimeType: string;
    readonly sizeBytes: number;
  } | null;
  readonly attachments: readonly {
    readonly id: string;
    readonly fileId: string;
    readonly sortOrder: number;
    readonly originalName: string;
    readonly detectedMimeType: string;
    readonly sizeBytes: number;
  }[];
  readonly createdByUserId: string;
  readonly createdByName: string;
  readonly reviewedByUserId: string | null;
  readonly reviewedAt: Date | null;
  readonly version: number;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface EventVisibilityFilter {
  readonly viewerUserId: string;
  readonly isCampusAdmin: boolean;
  readonly isDepartmentAdmin: boolean;
  readonly hodDepartmentIds: readonly string[];
  readonly studentClassId: string | null;
  readonly studentDepartmentId: string | null;
  readonly facultyPublishedClassIds: readonly string[];
  readonly facultyDepartmentIds: readonly string[];
}

export interface UploadedEventFileInput {
  readonly storageProvider: string;
  readonly storageKey: string;
  readonly originalName: string;
  readonly detectedMimeType: string;
  readonly extension: string;
  readonly sizeBytes: number;
  readonly sha256: string;
}
