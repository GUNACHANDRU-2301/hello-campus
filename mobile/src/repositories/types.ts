/**
 * Typed domain and repository contracts for Hello Campus mobile.
 * Screens and hooks consume these interfaces; no fake API success responses are permitted.
 */
import type {
  AnnouncementItemModel,
  AnnouncementListFilters,
  AssignmentAttachment,
  AssignmentCommentItem,
  AssignmentCommentVisibility,
  AssignmentItem,
  AttendanceStatus,
  AuthSession,
  ChangePasswordInput,
  CreateAnnouncementInput,
  CreateAssignmentInput,
  CreateEventRequestInput,
  DayOrderIndex,
  EventItemModel,
  EventQueryFilters,
  FacultyAttendanceRosterRow,
  FacultyPendingReviewItem,
  LowAttendanceStudentItem,
  FacultySubmissionItem,
  FacultyTodayAttendanceSession,
  MaterialItemModel,
  NotificationItemModel,
  NotificationPreferences,
  ReadOnlyProfileDetails,
  StudentAttendanceOverview,
  TimetableSlotItem,
  UpdateAnnouncementInput,
} from './domainModels';

export * from './domainModels';

export interface TodayCalendarDayResult {
  readonly dayOrder: DayOrderIndex;
  readonly dateIso: string;
  readonly isHoliday?: boolean;
  readonly holidayReason?: string | null;
  readonly isWorkingDay?: boolean;
}

export interface FacultyRepository {
  getTodaySchedule(): Promise<{
    readonly dayOrder: DayOrderIndex;
    readonly dateIso: string;
    readonly isHoliday?: boolean;
    readonly holidayReason?: string | null;
    readonly isWorkingDay?: boolean;
    readonly periodsPerDay?: number;
    readonly dayOrderCycleLength?: number;
    readonly timetableConfig?: TimetableConfig;
    readonly classes: readonly TimetableSlotItem[];
  }>;
  getPendingReviews(): Promise<readonly FacultyPendingReviewItem[]>;
  getLowAttendanceStudents?(): Promise<readonly LowAttendanceStudentItem[]>;
}

export interface AuthRepository {
  login(identifier: string, password: string): Promise<AuthSession>;
  logout(): Promise<void>;
  getCurrentSession(): Promise<AuthSession | null>;
  verifyCurrentSession?(): Promise<{
    readonly session: AuthSession;
    readonly verified: boolean;
  } | null>;
  supportsPasswordReset(): boolean;
  changePassword?(input: ChangePasswordInput): Promise<void>;
}

export interface ProfileRepository {
  getProfile(): Promise<ReadOnlyProfileDetails>;
  getNotificationPreferences(): Promise<NotificationPreferences>;
  updateNotificationPreferences(prefs: NotificationPreferences): Promise<NotificationPreferences>;
}

export interface TimetablePeriodConfig {
  readonly periodNumber: number;
  readonly startTime: string;
  readonly endTime: string;
}

export interface TimetableBreakConfig {
  readonly afterPeriod: number;
  readonly label: string;
  readonly durationLabel: string;
  readonly startTime: string;
  readonly endTime: string;
}

/** Per-class/department timetable structure supplied by the backend. */
export interface TimetableConfig {
  readonly dayOrderCycleLength: number;
  readonly periods: readonly TimetablePeriodConfig[];
  readonly breaks: readonly TimetableBreakConfig[];
}

export interface TimetableRepository {
  getTodayDayOrder(): Promise<TodayCalendarDayResult>;
  getTimetableConfig?(): Promise<TimetableConfig>;
  getSlotsForDayOrder(dayOrder: DayOrderIndex): Promise<readonly TimetableSlotItem[]>;
}

export interface AttendanceRepository {
  getStudentOverview(): Promise<StudentAttendanceOverview>;
  getTodaySessions?(): Promise<readonly FacultyTodayAttendanceSession[]>;
  getLowAttendanceStudents?(): Promise<readonly LowAttendanceStudentItem[]>;
  getSessionRoster(sessionId: string): Promise<{
    readonly sessionId: string;
    readonly editableUntilIso: string;
    readonly isSubmitted?: boolean;
    readonly isEditable?: boolean;
    readonly substitute?: boolean;
    readonly substituted?: boolean;
    readonly substituteFacultyName?: string;
    readonly originalFacultyName?: string;
    readonly rows: readonly FacultyAttendanceRosterRow[];
  }>;
  submitSessionAttendance(
    sessionId: string,
    records: readonly { studentId: string; status: AttendanceStatus }[]
  ): Promise<void>;
}

export interface CourseSelectOption {
  readonly label: string;
  readonly value: string;
}

export interface AssignmentRepository {
  listAssignments(): Promise<readonly AssignmentItem[]>;
  submitAssignment?(
    assignmentId: string,
    attachment: AssignmentAttachment
  ): Promise<AssignmentItem>;
  listComments?(
    assignmentId: string,
    studentId?: string
  ): Promise<readonly AssignmentCommentItem[]>;
  postComment?(
    assignmentId: string,
    input: {
      readonly body: string;
      readonly studentId?: string;
      readonly visibility?: AssignmentCommentVisibility;
    }
  ): Promise<AssignmentCommentItem>;
  createAssignment?(input: CreateAssignmentInput): Promise<AssignmentItem>;
  listSubmissions?(assignmentId: string): Promise<readonly FacultySubmissionItem[]>;
  listCourseOptions?(): Promise<readonly CourseSelectOption[]>;
}

export interface UploadMaterialInput {
  readonly title: string;
  readonly courseCode?: string;
  readonly classId?: string;
  readonly subjectTitle?: string;
  readonly file: AssignmentAttachment;
}

export interface MaterialOpenResult {
  readonly openedUrl?: string;
  readonly message?: string;
}

export interface MaterialRepository {
  listMaterials(courseCode?: string): Promise<readonly MaterialItemModel[]>;
  openMaterial?(material: MaterialItemModel): Promise<MaterialOpenResult | void>;
  uploadMaterial?(input: UploadMaterialInput): Promise<MaterialItemModel>;
  listCourseOptions?(): Promise<readonly CourseSelectOption[]>;
}

export interface AnnouncementRepository {
  listAnnouncements(filters?: AnnouncementListFilters): Promise<readonly AnnouncementItemModel[]>;
  getAnnouncement?(announcementId: string): Promise<AnnouncementItemModel>;
  markAsRead(announcementId: string): Promise<void>;
  createAnnouncement?(input: CreateAnnouncementInput): Promise<AnnouncementItemModel>;
  updateAnnouncement?(
    announcementId: string,
    input: UpdateAnnouncementInput
  ): Promise<AnnouncementItemModel>;
  deleteAnnouncement?(announcementId: string): Promise<void>;
  listClassOptions?(): Promise<readonly CourseSelectOption[]>;
  listNotifications?(): Promise<readonly NotificationItemModel[]>;
  markNotificationAsRead?(notificationId: string): Promise<void>;
  markAllNotificationsRead?(): Promise<void>;
}

export interface EventRepository {
  listEvents(filters?: EventQueryFilters): Promise<readonly EventItemModel[]>;
  getTodayEvents(date?: string): Promise<readonly EventItemModel[]>;
  getEventById(eventId: string): Promise<EventItemModel>;
  createEventRequest?(input: CreateEventRequestInput): Promise<EventItemModel>;
  listClassOptions?(): Promise<readonly CourseSelectOption[]>;
}
