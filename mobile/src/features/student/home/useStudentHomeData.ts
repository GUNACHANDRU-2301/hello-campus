import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { CAMPUS_RULES } from '../../../config/campusRules';
import { BackendNotConnectedError } from '../../../repositories/authRepository';
import {
  defaultStudentHomeRepositories,
  type StudentHomeRepositories,
} from '../../../repositories/campusRepositories';
import type {
  EventItemModel,
  StudentAttendanceOverview,
  TimetableConfig,
  TimetableSlotItem,
} from '../../../repositories/types';
import { useSessionStore } from '../../../store/sessionStore';
import { useUiStore } from '../../../store/uiStore';
import { getGreetingForHour } from '../../shared/dateFormat';
import { extractIstDateString } from '../../shared/istClock';
import { useIstLiveClock } from '../../shared/useIstLiveClock';
import {
  type CalendarDayContext,
  type LiveScheduleSummary,
  resolveLiveScheduleState,
} from '../../timetable/liveSchedule';
import { getTemporaryDefaultTimetableConfig } from '../../timetable/slotHelpers';
import type { StudentHomePayload } from './devFixtures';

export { getGreetingForHour };

/**
 * Selects the currently active class or next upcoming teaching class in Asia/Kolkata.
 * Returns `null` after academic hours, on holidays/non-working days, or when empty.
 */
export function pickNextClassSlot(
  slots: readonly TimetableSlotItem[],
  now: Date = new Date(),
  config: TimetableConfig = getTemporaryDefaultTimetableConfig(),
  calendarDay?: CalendarDayContext
): TimetableSlotItem | null {
  const summary = resolveLiveScheduleState({ slots, config, now, calendarDay });
  if (summary.status === 'COMPLETED' || summary.status === 'HOLIDAY' || summary.status === 'NO_CLASSES') {
    return null;
  }
  return summary.currentSlot ?? summary.nextSlot;
}

export function useStudentHomeData(
  repositories: StudentHomeRepositories = defaultStudentHomeRepositories
) {
  const session = useSessionStore((s) => s.session);
  const isDevPreview = useSessionStore((s) => s.isDevPreview);
  const devSampleEnabled = useUiStore((s) => s.devSampleDataEnabled);
  const isSampleActive = __DEV__ && devSampleEnabled;

  const query = useQuery<StudentHomePayload>({
    queryKey: ['student', 'home', isSampleActive ? 'dev-sample' : 'live'],
    queryFn: async () => {
      if (__DEV__ && isSampleActive) {
        // Guarded require inside __DEV__ lets Metro strip devFixtures from release bundles
        // while remaining compatible with Jest's CommonJS runtime.
        const { getDevStudentHomeSample } =
          require('./devFixtures') as typeof import('./devFixtures');
        const sample = getDevStudentHomeSample();
        if (sample) return sample;
      }

      const today = await repositories.timetable.getTodayDayOrder();
      const isHoliday = Boolean(today.isHoliday);
      const isWorkingDay = !isHoliday && today.isWorkingDay !== false && today.dayOrder > 0;
      const slots = isWorkingDay
        ? await repositories.timetable.getSlotsForDayOrder(today.dayOrder)
        : [];

      const optional = async <T>(fn: () => Promise<T>, fallback: T): Promise<T> => {
        try {
          return await fn();
        } catch (err) {
          if (err instanceof BackendNotConnectedError) return fallback;
          throw err;
        }
      };

      const config = repositories.timetable.getTimetableConfig
        ? await optional(() => repositories.timetable.getTimetableConfig!(), null)
        : null;
      const periodsPerDay = config?.periods.length || CAMPUS_RULES.periodsPerDay;

      const emptyAttendance: StudentAttendanceOverview = {
        overallPercentage: 0,
        totalAttended: 0,
        totalConducted: 0,
        subjects: [],
      };
      let todayEvents: readonly EventItemModel[] = [];
      let todayEventsError: string | null = null;
      const eventsPromise = repositories.events
        ? repositories.events
            .getTodayEvents()
            .then((rows) => {
              todayEvents = rows;
            })
            .catch((err) => {
              if (err instanceof BackendNotConnectedError) {
                todayEvents = [];
                todayEventsError = null;
              } else {
                todayEvents = [];
                todayEventsError =
                  err instanceof Error && err.message ? err.message : 'Unable to load events.';
              }
            })
        : Promise.resolve();

      const [attendance, assignments, announcements, notifications] = await Promise.all([
        optional(() => repositories.attendance.getStudentOverview(), emptyAttendance),
        optional(() => repositories.assignments.listAssignments(), []),
        optional(() => repositories.announcements.listAnnouncements(), []),
        optional(
          () =>
            repositories.announcements.listNotifications
              ? repositories.announcements.listNotifications()
              : Promise.resolve([]),
          []
        ),
        eventsPromise,
      ]);

      return {
        dayOrder: today.dayOrder,
        dateIso: today.dateIso,
        isHoliday,
        holidayReason: today.holidayReason ?? null,
        isWorkingDay,
        dayOrderCycleLength: config?.dayOrderCycleLength ?? CAMPUS_RULES.dayOrderCycleLength,
        periodsPerDay,
        timetableConfig: config ?? undefined,
        slots: slots.slice(0, periodsPerDay),
        attendance,
        assignments,
        announcements,
        todayEvents,
        todayEventsError,
        unreadNotificationCount: notifications.filter((n) => n.isUnread).length,
      };
    },
  });

  const data = query.data;
  const loadedDateStr = extractIstDateString(data?.dateIso);
  const { now, ist } = useIstLiveClock({
    onDateChange: () => {
      if (data && !isSampleActive) {
        void query.refetch();
      }
    },
    onForeground: (_now, parts) => {
      if (data && !isSampleActive && loadedDateStr && loadedDateStr !== parts.dateStr) {
        void query.refetch();
      }
    },
  });

  const greeting = useMemo(() => getGreetingForHour(ist.hour), [ist.hour]);
  const hasRealSession = Boolean(session && !isDevPreview && session.user.fullName?.trim());

  const firstName = useMemo(() => {
    if (!hasRealSession) return null;
    const raw = session?.user.fullName.trim() ?? '';
    return raw.split(/\s+/)[0] || null;
  }, [hasRealSession, session?.user.fullName]);

  const greetingHeadline = useMemo(() => {
    if (firstName) return `Hi, ${firstName}`;
    if (isSampleActive) return 'Hi, Student 1';
    return greeting;
  }, [firstName, greeting, isSampleActive]);

  const greetingSubtitle = hasRealSession || isSampleActive ? greeting : 'Hello Campus';

  const timetableConfig = useMemo(
    () => data?.timetableConfig ?? getTemporaryDefaultTimetableConfig(),
    [data?.timetableConfig]
  );
  const periodsPerDay =
    data?.periodsPerDay ?? (timetableConfig.periods.length || CAMPUS_RULES.periodsPerDay);
  const visibleSlots = useMemo(
    () => (data?.slots ?? []).slice(0, periodsPerDay),
    [data?.slots, periodsPerDay]
  );

  const liveSchedule: LiveScheduleSummary = useMemo(
    () =>
      resolveLiveScheduleState({
        slots: visibleSlots,
        config: timetableConfig,
        now,
        calendarDay: data
          ? {
              dateIso: data.dateIso,
              dayOrder: data.dayOrder,
              isHoliday: data.isHoliday,
              holidayReason: data.holidayReason,
              isWorkingDay: data.isWorkingDay,
            }
          : undefined,
      }),
    [visibleSlots, timetableConfig, now, data]
  );

  const nextClass = useMemo(
    () =>
      liveSchedule.status === 'COMPLETED' ||
      liveSchedule.status === 'HOLIDAY' ||
      liveSchedule.status === 'NO_CLASSES'
        ? null
        : (liveSchedule.currentSlot ?? liveSchedule.nextSlot),
    [liveSchedule]
  );

  const isEmpty = Boolean(
    data &&
    !data.isHoliday &&
    data.isWorkingDay !== false &&
    visibleSlots.length === 0 &&
    data.assignments.length === 0 &&
    data.announcements.length === 0 &&
    (data.todayEvents?.length ?? 0) === 0 &&
    !data.todayEventsError &&
    data.attendance.totalConducted === 0
  );

  const errorMessage =
    query.error instanceof Error && query.error.message
      ? query.error.message
      : 'Unable to reach campus services.';

  return {
    now,
    firstName,
    greeting,
    greetingHeadline,
    greetingSubtitle,
    isSampleActive,
    isLoading: query.isLoading,
    isRefetching: query.isRefetching && !query.isLoading,
    isError: query.isError,
    errorMessage,
    isEmpty,
    data,
    timetableConfig,
    unreadNotificationCount: data?.unreadNotificationCount ?? 0,
    visibleSlots,
    nextClass,
    liveSchedule,
    refetch: query.refetch,
  };
}
