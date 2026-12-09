/**
 * Core typed domain models shared across Hello Campus mobile repositories and UI hooks.
 */

export type UserRole = 'student' | 'faculty' | 'admin';

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'onDuty';

export type DayOrderIndex = number; // 1..CAMPUS_RULES.dayOrderCycleLength

export interface UserProfile {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly role: UserRole;
  readonly department: string;
  readonly classOrSection?: string;
  readonly rollOrStaffId?: string;
  readonly mustRotatePassword?: boolean;
  readonly avatarUrl?: string;
}

export interface ReadOnlyProfileDetails {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly role: UserRole;
  readonly department: string;
  readonly classOrSection?: string;
  readonly rollOrStaffId?: string;
  readonly academicBatch?: string;
}

export interface NotificationPreferences {
  readonly announcements: boolean;
  readonly assignments: boolean;
  readonly timetableAndAttendance: boolean;
}

export interface ChangePasswordInput {
  readonly currentPassword: string;
  readonly newPassword: string;
}

export interface AuthSession {
  readonly accessToken: string;
  readonly user: UserProfile;
}

export type TimetableSlotType = 'theory' | 'practical' | 'project' | 'library' | 'free';

export interface TimetableSlotItem {
  readonly id: string;
  readonly dayOrder: DayOrderIndex;
  readonly periodNumber: number;
  /** Number of consecutive periods spanned (defaults to 1, e.g. 2-3 for Mini Project). */
  readonly periodSpan?: number;
  readonly startTime: string;
  readonly endTime: string;
  readonly courseCode?: string;
  readonly courseTitle: string;
  /** Canonical subject label (falls back to courseTitle when omitted). */
  readonly subject?: string;
  readonly room: string;
  readonly instructorName?: string;
  /** Supports single or multiple faculty initials assigned to one slot (e.g. ['KR', 'MK']). */
  readonly facultyInitials?: readonly string[];
  readonly slotType?: TimetableSlotType;
  readonly batchOrSection?: string;
}

export interface SubjectAttendanceSummary {
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly attendedClasses: number;
  readonly totalClasses: number;
  readonly percentage: number;
}

export interface StudentAttendanceOverview {
  readonly overallPercentage: number;
  readonly totalAttended: number;
  readonly totalConducted: number;
  readonly thresholdPercent?: number;
  readonly subjects: readonly SubjectAttendanceSummary[];
}

export interface FacultyTodayAttendanceSession {
  readonly sessionId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly periodLabel: string;
  readonly isSubmitted?: boolean;
  readonly isEditable?: boolean;
  readonly editableUntilIso?: string;
}

export interface FacultyAttendanceRosterRow {
  readonly studentId: string;
  readonly rollNumber: string;
  readonly fullName: string;
  readonly status: AttendanceStatus;
}

export interface AssignmentAttachment {
  readonly name: string;
  readonly sizeLabel: string;
  readonly uri?: string;
  readonly mimeType?: string;
}

export type AssignmentCommentVisibility = 'private' | 'classWide';

export interface AssignmentCommentItem {
  readonly id: string;
  readonly assignmentId: string;
  readonly threadStudentId?: string;
  readonly authorName: string;
  readonly authorRole: 'student' | 'faculty';
  readonly body: string;
  /** Server-governed visibility (private 1:1 student-faculty thread in B4b). */
  readonly visibility?: AssignmentCommentVisibility;
  readonly createdAtIso: string;
}

export interface CreateAssignmentInput {
  readonly title: string;
  readonly description: string;
  readonly dueAtIso: string;
  readonly classOrCourseCode: string;
  readonly attachment?: AssignmentAttachment | null;
}

export interface FacultySubmissionItem {
  readonly submissionId: string;
  readonly assignmentId: string;
  readonly studentId?: string;
  readonly studentName: string;
  readonly rollNumber: string;
  readonly submittedAtIso?: string;
  readonly isLate?: boolean;
  readonly attachmentName?: string;
  readonly status: 'pending' | 'submitted' | 'graded' | 'overdue';
  readonly scoreLabel?: string;
}

export interface AssignmentItem {
  readonly id: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly title: string;
  readonly description: string;
  readonly dueAtIso: string;
  readonly status: 'pending' | 'submitted' | 'graded' | 'overdue';
  readonly isLate?: boolean;
  readonly allowResubmission?: boolean;
  readonly scoreLabel?: string;
  readonly attachment?: AssignmentAttachment | null;
  readonly submittedAttachment?: AssignmentAttachment | null;
  readonly submittedAtIso?: string;
}

export interface MaterialItemModel {
  readonly id: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly title: string;
  readonly fileType: 'pdf' | 'slides' | 'doc' | 'sheet' | 'link';
  readonly sizeLabel: string;
  readonly uploadedAtIso: string;
  readonly downloadUrl: string;
  readonly fileName?: string;
}

export type AnnouncementCategory = 'academic' | 'exam' | 'campus' | 'urgent';
export type AnnouncementPriority = 'normal' | 'important' | 'urgent' | 'high';
export type AnnouncementAudience = 'class' | 'department' | 'all';

export interface AnnouncementImageItem {
  readonly url: string;
  readonly width: number;
  readonly height: number;
  readonly altText?: string;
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
  'announcement' | 'assignment' | 'attendance' | 'timetable' | 'materials';

export interface NotificationItemModel {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly createdAtIso: string;
  readonly isUnread: boolean;
  readonly targetKind: NotificationTargetKind;
  readonly targetId?: string;
}

export interface FacultyPendingReviewItem {
  readonly assignmentId: string;
  readonly courseCode: string;
  readonly title: string;
  readonly pendingCount: number;
  readonly totalCount: number;
  readonly dueAtIso: string;
}
