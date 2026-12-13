export type AnnouncementCategory = "academic" | "exam" | "campus" | "urgent";
export type AnnouncementPriority = "normal" | "important" | "urgent" | "high";
export type AnnouncementAudience = "class" | "department" | "all";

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
  readonly category: AnnouncementCategory;
  readonly priority: AnnouncementPriority;
  readonly audience: AnnouncementAudience;
  readonly targetClassId: string | null;
  readonly targetClassIds?: readonly string[];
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
  readonly attachments?: readonly AnnouncementAttachmentDto[];
}

export interface CreateAnnouncementWebPayload {
  readonly title: string;
  readonly body: string;
  readonly category: AnnouncementCategory;
  readonly priority: "normal" | "important" | "urgent";
  readonly audience: AnnouncementAudience;
  readonly targetDepartmentId?: string;
  readonly targetClassIds?: readonly string[];
  readonly isPinned: boolean;
  readonly eventTitle?: string;
  readonly registrationUrl?: string;
  readonly registrationDeadlineIso?: string;
  readonly eventStartIso?: string;
  readonly eventEndIso?: string;
  readonly venue?: string;
  readonly attachments?: readonly File[];
}

export interface UpdateAnnouncementWebPayload {
  readonly title?: string;
  readonly body?: string;
  readonly category?: AnnouncementCategory;
  readonly priority?: AnnouncementPriority;
  readonly isPinned?: boolean;
  readonly eventTitle?: string | null;
  readonly registrationUrl?: string | null;
  readonly registrationDeadlineIso?: string | null;
  readonly eventStartIso?: string | null;
  readonly eventEndIso?: string | null;
  readonly venue?: string | null;
}
