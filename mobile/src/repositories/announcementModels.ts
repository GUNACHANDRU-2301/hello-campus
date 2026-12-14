export type AnnouncementCategory = 'academic' | 'exam' | 'campus' | 'urgent';
export type AnnouncementPriority = 'normal' | 'important' | 'urgent' | 'high';
export type AnnouncementAudience = 'class' | 'department' | 'all';

export interface AnnouncementImageItem {
  readonly url: string;
  readonly width: number;
  readonly height: number;
  readonly altText?: string;
}

export interface AnnouncementAttachmentItem {
  readonly id: string;
  readonly fileId: string;
  readonly downloadUrl: string;
  readonly mimeType: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly sizeLabel: string;
}

export interface PickedAnnouncementAttachment {
  readonly name: string;
  readonly sizeLabel: string;
  readonly uri?: string;
  readonly mimeType?: string;
}

export interface AnnouncementItemModel {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly category: AnnouncementCategory;
  readonly priority: AnnouncementPriority;
  readonly publishedAtIso: string;
  readonly editedAtIso?: string | null;
  readonly isEdited?: boolean;
  readonly isUnread: boolean;
  readonly isPinned?: boolean;
  readonly audience?: AnnouncementAudience;
  readonly targetClassId?: string | null;
  readonly targetDepartmentId?: string | null;
  readonly eventTitle?: string;
  readonly authorUserId?: string;
  readonly authorName?: string;
  readonly images?: readonly AnnouncementImageItem[];
  readonly attachments?: readonly AnnouncementAttachmentItem[];
  readonly registrationUrl?: string;
  readonly registrationDeadlineIso?: string;
  readonly eventStartIso?: string;
  readonly eventEndIso?: string;
  readonly venue?: string;
}

export interface AnnouncementListFilters {
  readonly category?: AnnouncementCategory;
  readonly priority?: AnnouncementPriority;
  readonly unreadOnly?: boolean;
  readonly pinnedOnly?: boolean;
  readonly search?: string;
}

export interface CreateAnnouncementInput {
  readonly title: string;
  readonly body: string;
  readonly audience: AnnouncementAudience;
  readonly targetClassId?: string;
  readonly targetDepartmentId?: string;
  readonly priority: 'normal' | 'important' | 'urgent';
  readonly category?: AnnouncementCategory;
  readonly isPinned?: boolean;
  readonly images?: readonly AnnouncementImageItem[];
  readonly attachments?: readonly PickedAnnouncementAttachment[];
  readonly eventTitle?: string;
  readonly registrationUrl?: string;
  readonly registrationDeadlineIso?: string;
  readonly eventStartIso?: string;
  readonly eventEndIso?: string;
  readonly venue?: string;
}

export interface UpdateAnnouncementInput {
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

export type NotificationTargetKind =
  | 'announcement'
  | 'assignment'
  | 'attendance'
  | 'timetable'
  | 'materials'
  | 'event';

export interface NotificationItemModel {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly createdAtIso: string;
  readonly isUnread: boolean;
  readonly targetKind: NotificationTargetKind;
  readonly targetId?: string;
}
