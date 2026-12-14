export type EventWorkflowStatus =
  | "draft"
  | "pending_approval"
  | "published"
  | "cancelled"
  | "postponed";

export type EventLiveStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "UPCOMING"
  | "HAPPENING_NOW"
  | "COMPLETED"
  | "CANCELLED"
  | "POSTPONED";

export type EventCategory =
  | "academic"
  | "cultural"
  | "sports"
  | "workshop"
  | "seminar"
  | "club"
  | "placement"
  | "campus";

export type EventVisibility = "college" | "department" | "class";

export type EventListViewFilter = "all" | "today" | "upcoming" | "past";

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

export interface CreateEventWebPayload {
  readonly title: string;
  readonly description: string;
  readonly category: EventCategory;
  readonly venue: string;
  readonly organizingDepartmentId?: string | null;
  readonly visibility: EventVisibility;
  readonly targetDepartmentId?: string | null;
  readonly targetClassIds?: readonly string[];
  readonly startDate: string;
  readonly endDate?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly isAllDay: boolean;
  readonly registrationUrl?: string | null;
  readonly publish: boolean;
  readonly poster?: File | null;
  readonly attachments?: readonly File[];
}

export interface UpdateEventWebPayload {
  readonly title?: string;
  readonly description?: string;
  readonly category?: EventCategory;
  readonly venue?: string;
  readonly organizingDepartmentId?: string | null;
  readonly visibility?: EventVisibility;
  readonly targetDepartmentId?: string | null;
  readonly targetClassIds?: readonly string[];
  readonly startDate?: string;
  readonly endDate?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly isAllDay?: boolean;
  readonly registrationUrl?: string | null;
  readonly removePoster?: boolean;
  readonly poster?: File | null;
  readonly removeAttachmentIds?: readonly string[];
  readonly attachments?: readonly File[];
}

export interface PostponeEventWebPayload {
  readonly statusReason: string;
  readonly startDate?: string;
  readonly endDate?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly isAllDay?: boolean;
}
