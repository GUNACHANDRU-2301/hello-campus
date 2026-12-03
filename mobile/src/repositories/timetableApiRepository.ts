import { apiRequest } from '../api/apiClient';
import { BackendNotConnectedError } from '../api/apiErrors';
import { getTemporaryDefaultTimetableConfig } from '../features/timetable/slotHelpers';
import type {
  DayOrderIndex,
  FacultyPendingReviewItem,
  FacultyRepository,
  TimetableBreakConfig,
  TimetableConfig,
  TimetablePeriodConfig,
  TimetableRepository,
  TimetableSlotItem,
  TimetableSlotType,
} from './types';

interface BackendCalendarTodayResponse {
  readonly calendarDay: {
    readonly date: string;
    readonly dayOrder: number | null;
    readonly isHoliday: boolean;
    readonly holidayReason: string | null;
  } | null;
}

interface BackendSlotItem {
  readonly id: string;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly slotType: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly room: string;
  readonly batchOrSection: string | null;
  readonly faculty: readonly {
    readonly facultyId: string;
    readonly initials: string;
    readonly fullName: string;
  }[];
}

interface BackendFacultySlotItem {
  readonly slotId: string;
  readonly classId: string;
  readonly classCode: string;
  readonly className: string;
  readonly departmentCode: string;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly startTime: string | null;
  readonly endTime: string | null;
  readonly slotType: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly room: string;
  readonly batchOrSection: string | null;
}

interface BackendConfigDto {
  readonly dayOrderCycleLength: number;
  readonly periodsPerDay: number;
  readonly periods: readonly TimetablePeriodConfig[];
  readonly breaks: readonly TimetableBreakConfig[];
}

interface BackendMyTimetableResponse {
  readonly mode: 'student' | 'faculty';
  readonly config?: BackendConfigDto | null;
  readonly timetable?: {
    readonly status: string;
    readonly slots: readonly BackendSlotItem[];
  } | null;
  readonly facultySlots?: readonly BackendFacultySlotItem[];
}

function mapSlotType(raw: string): TimetableSlotType {
  const lower = raw.toLowerCase();
  if (lower === 'practical' || lower === 'project' || lower === 'library' || lower === 'free') {
    return lower;
  }
  return 'theory';
}

function resolvePeriodTimes(
  config: TimetableConfig,
  periodNumber: number,
  periodSpan: number
): { readonly startTime: string; readonly endTime: string } {
  const startPeriod = config.periods.find((p) => p.periodNumber === periodNumber);
  const endPeriod = config.periods.find((p) => p.periodNumber === periodNumber + periodSpan - 1);
  return {
    startTime: startPeriod?.startTime ?? '',
    endTime: endPeriod?.endTime ?? startPeriod?.endTime ?? '',
  };
}

function mapConfigDto(cfg?: BackendConfigDto | null): TimetableConfig {
  if (!cfg) return getTemporaryDefaultTimetableConfig();
  return {
    dayOrderCycleLength: cfg.dayOrderCycleLength,
    periods: cfg.periods,
    breaks: cfg.breaks,
  };
}

function mapTimetableResponseSlots(
  res: BackendMyTimetableResponse,
  dayOrder: DayOrderIndex
): readonly TimetableSlotItem[] {
  const config = mapConfigDto(res.config);
  if (res.mode === 'faculty') {
    return (res.facultySlots ?? [])
      .filter((s) => s.dayOrder === dayOrder)
      .map((s) => {
        const times =
          s.startTime && s.endTime
            ? { startTime: s.startTime, endTime: s.endTime }
            : resolvePeriodTimes(config, s.periodNumber, s.periodSpan);
        return {
          id: s.slotId,
          dayOrder: s.dayOrder,
          periodNumber: s.periodNumber,
          periodSpan: s.periodSpan,
          startTime: times.startTime,
          endTime: times.endTime,
          courseCode: s.courseCode,
          courseTitle: s.courseTitle,
          subject: s.courseTitle,
          room: s.room,
          slotType: mapSlotType(s.slotType),
          batchOrSection: s.batchOrSection ?? s.classCode,
        };
      });
  }

  return (res.timetable?.slots ?? [])
    .filter((s) => s.dayOrder === dayOrder)
    .map((s) => {
      const times = resolvePeriodTimes(config, s.periodNumber, s.periodSpan);
      return {
        id: s.id,
        dayOrder: s.dayOrder,
        periodNumber: s.periodNumber,
        periodSpan: s.periodSpan,
        startTime: times.startTime,
        endTime: times.endTime,
        courseCode: s.courseCode,
        courseTitle: s.courseTitle,
        subject: s.courseTitle,
        room: s.room,
        instructorName: s.faculty.map((f) => f.fullName).join(', ') || undefined,
        facultyInitials: s.faculty.map((f) => f.initials),
        slotType: mapSlotType(s.slotType),
        batchOrSection: s.batchOrSection ?? undefined,
      };
    });
}

let inFlightMyTimetable: Promise<BackendMyTimetableResponse> | null = null;

function fetchMyTimetableCoalesced(): Promise<BackendMyTimetableResponse> {
  if (!inFlightMyTimetable) {
    inFlightMyTimetable = apiRequest<BackendMyTimetableResponse>('/api/v1/timetables/me').finally(
      () => {
        inFlightMyTimetable = null;
      }
    );
  }
  return inFlightMyTimetable;
}

/** Live published-only Timetable & Calendar repository backed by Phase B3 endpoints. */
export const realTimetableRepository: TimetableRepository = {
  async getTodayDayOrder(): Promise<{ dayOrder: DayOrderIndex; dateIso: string }> {
    const res = await apiRequest<BackendCalendarTodayResponse>('/api/v1/calendar/today');
    const day = res.calendarDay;
    if (!day) {
      throw new Error("Today's Day Order has not been configured in the academic calendar yet.");
    }
    if (day.isHoliday || day.dayOrder === null) {
      throw new Error(
        day.holidayReason
          ? `Academic holiday today: ${day.holidayReason}`
          : 'No instructional Day Order scheduled for today.'
      );
    }
    return { dayOrder: day.dayOrder, dateIso: day.date };
  },

  async getTimetableConfig(): Promise<TimetableConfig> {
    const res = await fetchMyTimetableCoalesced();
    return mapConfigDto(res.config);
  },

  async getSlotsForDayOrder(dayOrder: DayOrderIndex): Promise<readonly TimetableSlotItem[]> {
    const res = await fetchMyTimetableCoalesced();
    return mapTimetableResponseSlots(res, dayOrder);
  },
};

/** Live Faculty schedule repository derived from published class slots + calendar Day Order. */
export const realFacultyRepository: FacultyRepository = {
  async getTodaySchedule() {
    const [today, myTimetable] = await Promise.all([
      realTimetableRepository.getTodayDayOrder(),
      fetchMyTimetableCoalesced(),
    ]);
    return {
      dayOrder: today.dayOrder,
      dateIso: today.dateIso,
      classes: mapTimetableResponseSlots(myTimetable, today.dayOrder),
    };
  },

  async getPendingReviews(): Promise<readonly FacultyPendingReviewItem[]> {
    throw new BackendNotConnectedError(
      'Assignment pending reviews endpoint is not connected yet (Phase B4).'
    );
  },
};
