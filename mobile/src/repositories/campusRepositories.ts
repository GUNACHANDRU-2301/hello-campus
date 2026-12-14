import { realAnnouncementRepository } from './announcementApiRepository';
import { realAssignmentRepository } from './assignmentApiRepository';
import { realAttendanceRepository } from './attendanceApiRepository';
import { realEventRepository } from './eventApiRepository';
import { realMaterialRepository } from './materialApiRepository';
import { realProfileRepository } from './profileApiRepository';
import { realFacultyRepository, realTimetableRepository } from './timetableApiRepository';
import type {
  AnnouncementRepository,
  AssignmentRepository,
  AttendanceRepository,
  EventRepository,
  FacultyRepository,
  MaterialRepository,
  ProfileRepository,
  TimetableRepository,
} from './types';

export const defaultTimetableRepository: TimetableRepository = realTimetableRepository;

export const defaultAttendanceRepository: AttendanceRepository = realAttendanceRepository;

export const defaultAssignmentRepository: AssignmentRepository = realAssignmentRepository;

export const defaultMaterialRepository: MaterialRepository = realMaterialRepository;

export const defaultAnnouncementRepository: AnnouncementRepository = realAnnouncementRepository;

export const defaultEventRepository: EventRepository = realEventRepository;

export interface StudentHomeRepositories {
  readonly timetable: TimetableRepository;
  readonly attendance: AttendanceRepository;
  readonly assignments: AssignmentRepository;
  readonly announcements: AnnouncementRepository;
  readonly events?: EventRepository;
}

export const defaultStudentHomeRepositories: StudentHomeRepositories = {
  timetable: defaultTimetableRepository,
  attendance: defaultAttendanceRepository,
  assignments: defaultAssignmentRepository,
  announcements: defaultAnnouncementRepository,
  events: defaultEventRepository,
};

export const defaultFacultyRepository: FacultyRepository = realFacultyRepository;

export const defaultProfileRepository: ProfileRepository = realProfileRepository;

export interface FacultyHomeRepositories {
  readonly faculty: FacultyRepository;
  readonly attendance?: Pick<AttendanceRepository, 'getTodaySessions' | 'getLowAttendanceStudents'>;
  readonly announcements: AnnouncementRepository;
  readonly events?: EventRepository;
}

export const defaultFacultyHomeRepositories: FacultyHomeRepositories = {
  faculty: defaultFacultyRepository,
  attendance: defaultAttendanceRepository,
  announcements: defaultAnnouncementRepository,
  events: defaultEventRepository,
};
