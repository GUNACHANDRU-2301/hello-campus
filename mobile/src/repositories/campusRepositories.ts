import { BackendNotConnectedError } from './authRepository';
import type {
  AnnouncementItemModel,
  AnnouncementRepository,
  AssignmentAttachment,
  AssignmentCommentItem,
  AssignmentItem,
  AssignmentRepository,
  AttendanceRepository,
  CreateAnnouncementInput,
  CreateAssignmentInput,
  DayOrderIndex,
  FacultyAttendanceRosterRow,
  FacultyPendingReviewItem,
  FacultyRepository,
  FacultySubmissionItem,
  MaterialItemModel,
  MaterialOpenResult,
  MaterialRepository,
  NotificationItemModel,
  NotificationPreferences,
  ProfileRepository,
  ReadOnlyProfileDetails,
  StudentAttendanceOverview,
  TimetableConfig,
  TimetableRepository,
  TimetableSlotItem,
  UploadMaterialInput,
} from './types';

export const defaultTimetableRepository: TimetableRepository = {
  async getTodayDayOrder(): Promise<{ dayOrder: DayOrderIndex; dateIso: string }> {
    throw new BackendNotConnectedError();
  },
  async getTimetableConfig(): Promise<TimetableConfig> {
    throw new BackendNotConnectedError();
  },
  async getSlotsForDayOrder(_dayOrder: DayOrderIndex): Promise<readonly TimetableSlotItem[]> {
    throw new BackendNotConnectedError();
  },
};

export const defaultAttendanceRepository: AttendanceRepository = {
  async getStudentOverview(): Promise<StudentAttendanceOverview> {
    throw new BackendNotConnectedError();
  },
  async getSessionRoster(_sessionId: string): Promise<{
    readonly sessionId: string;
    readonly editableUntilIso: string;
    readonly rows: readonly FacultyAttendanceRosterRow[];
  }> {
    throw new BackendNotConnectedError();
  },
  async submitSessionAttendance(): Promise<void> {
    throw new BackendNotConnectedError();
  },
};

export const defaultAssignmentRepository: AssignmentRepository = {
  async listAssignments(): Promise<readonly AssignmentItem[]> {
    throw new BackendNotConnectedError();
  },
  async submitAssignment(
    _assignmentId: string,
    _attachment: AssignmentAttachment
  ): Promise<AssignmentItem> {
    throw new BackendNotConnectedError();
  },
  async listComments(_assignmentId: string): Promise<readonly AssignmentCommentItem[]> {
    throw new BackendNotConnectedError();
  },
  async postComment(): Promise<AssignmentCommentItem> {
    throw new BackendNotConnectedError();
  },
  async createAssignment(_input: CreateAssignmentInput): Promise<AssignmentItem> {
    throw new BackendNotConnectedError();
  },
  async listSubmissions(_assignmentId: string): Promise<readonly FacultySubmissionItem[]> {
    throw new BackendNotConnectedError();
  },
};

export const defaultMaterialRepository: MaterialRepository = {
  async listMaterials(_courseCode?: string): Promise<readonly MaterialItemModel[]> {
    throw new BackendNotConnectedError();
  },
  async openMaterial(_material: MaterialItemModel): Promise<MaterialOpenResult | void> {
    throw new BackendNotConnectedError();
  },
  async uploadMaterial(_input: UploadMaterialInput): Promise<MaterialItemModel> {
    throw new BackendNotConnectedError();
  },
};

export const defaultAnnouncementRepository: AnnouncementRepository = {
  async listAnnouncements(): Promise<readonly AnnouncementItemModel[]> {
    throw new BackendNotConnectedError();
  },
  async markAsRead(_announcementId: string): Promise<void> {
    throw new BackendNotConnectedError();
  },
  async createAnnouncement(_input: CreateAnnouncementInput): Promise<AnnouncementItemModel> {
    throw new BackendNotConnectedError();
  },
  async listNotifications(): Promise<readonly NotificationItemModel[]> {
    throw new BackendNotConnectedError();
  },
  async markNotificationAsRead(_notificationId: string): Promise<void> {
    throw new BackendNotConnectedError();
  },
  async markAllNotificationsRead(): Promise<void> {
    throw new BackendNotConnectedError();
  },
};

export interface StudentHomeRepositories {
  readonly timetable: TimetableRepository;
  readonly attendance: AttendanceRepository;
  readonly assignments: AssignmentRepository;
  readonly announcements: AnnouncementRepository;
}

export const defaultStudentHomeRepositories: StudentHomeRepositories = {
  timetable: defaultTimetableRepository,
  attendance: defaultAttendanceRepository,
  assignments: defaultAssignmentRepository,
  announcements: defaultAnnouncementRepository,
};

export const defaultFacultyRepository: FacultyRepository = {
  async getTodaySchedule() {
    throw new BackendNotConnectedError();
  },
  async getPendingReviews(): Promise<readonly FacultyPendingReviewItem[]> {
    throw new BackendNotConnectedError();
  },
};

export const defaultProfileRepository: ProfileRepository = {
  async getProfile(): Promise<ReadOnlyProfileDetails> {
    throw new BackendNotConnectedError();
  },
  async getNotificationPreferences(): Promise<NotificationPreferences> {
    throw new BackendNotConnectedError();
  },
  async updateNotificationPreferences(
    _prefs: NotificationPreferences
  ): Promise<NotificationPreferences> {
    throw new BackendNotConnectedError();
  },
};

export interface FacultyHomeRepositories {
  readonly faculty: FacultyRepository;
  readonly announcements: AnnouncementRepository;
}

export const defaultFacultyHomeRepositories: FacultyHomeRepositories = {
  faculty: defaultFacultyRepository,
  announcements: defaultAnnouncementRepository,
};
