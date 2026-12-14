import type { PickedAnnouncementAttachment } from './announcementModels';

export type EventWorkflowStatus =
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

export type EventCategory =
  | 'academic'
  | 'cultural'
  | 'sports'
  | 'workshop'
  | 'seminar'
  | 'club'
  | 'placement'
  | 'campus';

export type EventVisibility = 'college' | 'department' | 'class';

export type EventListFilter = 'today' | 'upcoming' | 'past' | 'all';

export interface EventPosterItem {
  readonly fileId: string;
  readonly url: string;
  readonly mimeType: string;
  readonly fileName: string;
  readonly sizeBytes: number;
}

export interface EventAttachmentItem {
  readonly id: string;
  readonly fileId: string;
  readonly downloadUrl: string;
  readonly mimeType: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly sizeLabel: string;
}

export interface EventItemModel {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: EventCategory;
  readonly venue: string;
  readonly organizingDepartmentId: string | null;
  readonly organizingDepartmentName: string | null;
  readonly startsAtIso: string;
  readonly endsAtIso: string;
  readonly isAllDay: boolean;
  readonly isMultiDay: boolean;
  readonly registrationUrl: string | null;
  readonly workflowStatus: EventWorkflowStatus;
  readonly liveStatus: EventLiveStatus;
  readonly statusReason: string | null;
  readonly visibility: EventVisibility;
  readonly targetDepartmentId: string | null;
  readonly targetDepartmentName: string | null;
  readonly targetClassIds: readonly string[];
  readonly poster: EventPosterItem | null;
  readonly attachments: readonly EventAttachmentItem[];
  readonly createdByUserId: string;
  readonly createdByName: string;
  readonly publishedAtIso: string | null;
  readonly reviewedAtIso: string | null;
  readonly version: number;
  readonly createdAtIso: string;
  readonly updatedAtIso: string;
}

export interface EventQueryFilters {
  readonly filter?: EventListFilter;
  readonly date?: string;
  readonly category?: EventCategory;
  readonly workflowStatus?: EventWorkflowStatus;
  readonly search?: string;
}

export interface CreateEventRequestInput {
  readonly title: string;
  readonly description: string;
  readonly category: EventCategory;
  readonly venue: string;
  readonly visibility: EventVisibility;
  readonly targetClassIds?: readonly string[];
  readonly startDate: string;
  readonly endDate?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly isAllDay: boolean;
  readonly registrationUrl?: string;
  readonly posterUri?: string;
  readonly posterName?: string;
  readonly posterMimeType?: string;
  readonly attachments?: readonly PickedAnnouncementAttachment[];
}
