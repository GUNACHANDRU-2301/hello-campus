import { realAssignmentRepository } from './assignmentApiRepository';
import { realAttendanceRepository } from './attendanceApiRepository';
import { BackendNotConnectedError } from './authRepository';
import { realMaterialRepository } from './materialApiRepository';
import { realFacultyRepository, realTimetableRepository } from './timetableApiRepository';
import type {
  AnnouncementItemModel,
  AnnouncementRepository,
  AssignmentRepository,
  AttendanceRepository,
  CreateAnnouncementInput,
  FacultyRepository,
  MaterialRepository,
  NotificationItemModel,
  NotificationPreferences,
  ProfileRepository,
  ReadOnlyProfileDetails,
  TimetableRepository,
} from './types';

export const defaultTimetableRepository: TimetableRepository = realTimetableRepository;

export const defaultAttendanceRepository: AttendanceRepository = realAttendanceRepository;

export const defaultAssignmentRepository: AssignmentRepository = realAssignmentRepository;

export const defaultMaterialRepository: MaterialRepository = realMaterialRepository;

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

export const defaultFacultyRepository: FacultyRepository = realFacultyRepository;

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
