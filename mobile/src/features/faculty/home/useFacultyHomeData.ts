import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { CAMPUS_RULES } from '../../../config/campusRules';
import { BackendNotConnectedError } from '../../../repositories/authRepository';
import {
  defaultAttendanceRepository,
  defaultFacultyHomeRepositories,
  type FacultyHomeRepositories,
} from '../../../repositories/campusRepositories';
import { useSessionStore } from '../../../store/sessionStore';
import { useUiStore } from '../../../store/uiStore';
import { getGreetingForHour } from '../../shared/dateFormat';
import { extractIstDateString } from '../../shared/istClock';
import { useIstLiveClock } from '../../shared/useIstLiveClock';
import { detectCurrentIstPeriodNumber } from '../../timetable/liveSchedule';
import { getTemporaryDefaultTimetableConfig } from '../../timetable/slotHelpers';
import type { EventItemModel } from '../../../repositories/types';
import type { FacultyHomePayload } from './devFixtures';

export function useFacultyHomeData(
  repositories: FacultyHomeRepositories = defaultFacultyHomeRepositories
) {
  const session = useSessionStore((s) => s.session);
  const isDevPreview = useSessionStore((s) => s.isDevPreview);
  const devSampleEnabled = useUiStore((s) => s.devSampleDataEnabled);
  const isSampleActive = __DEV__ && devSampleEnabled;

  const query = useQuery<FacultyHomePayload>({
    queryKey: ['faculty', 'home', isSampleActive ? 'dev-sample' : 'live'],
    queryFn: async () => {
      if (__DEV__ && isSampleActive) {
        // Guarded require inside __DEV__ lets Metro strip devFixtures from release bundles
        // while remaining compatible with Jest's CommonJS runtime.
        const { getDevFacultyHomeSample } =
          require('./devFixtures') as typeof import('./devFixtures');
        const sample = getDevFacultyHomeSample();
        if (sample) return sample;
      }

      const schedule = await repositories.faculty.getTodaySchedule();
      const optionalList = async <T>(fn: () => Promise<readonly T[]>): Promise<readonly T[]> => {
        try {
          return await fn();
        } catch (err) {
          if (err instanceof BackendNotConnectedError) return [];
          throw err;
        }
      };
      const attendanceRepository = repositories.attendance ?? defaultAttendanceRepository;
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

      const [pendingReviews, announcements, notifications, todaySessions, lowAttendanceStudents] =
        await Promise.all([
          optionalList(() => repositories.faculty.getPendingReviews()),
          optionalList(() => repositories.announcements.listAnnouncements()),
          optionalList(() =>
            repositories.announcements.listNotifications
              ? repositories.announcements.listNotifications()
              : Promise.resolve([])
          ),
          optionalList(() =>
            attendanceRepository.getTodaySessions
              ? attendanceRepository.getTodaySessions()
              : Promise.resolve([])
          ),
          optionalList(() =>
            attendanceRepository.getLowAttendanceStudents
              ? attendanceRepository.getLowAttendanceStudents()
              : Promise.resolve([])
          ),
          eventsPromise,
        ]);

      const config = schedule.timetableConfig ?? getTemporaryDefaultTimetableConfig();
      const maxPeriods =
        schedule.periodsPerDay || config.periods.length || CAMPUS_RULES.periodsPerDay;
      const isHoliday = Boolean(schedule.isHoliday);
      const isWorkingDay = !isHoliday && schedule.isWorkingDay !== false && schedule.dayOrder > 0;
      const classes = isWorkingDay ? schedule.classes.slice(0, maxPeriods) : [];
      return {
        dayOrder: schedule.dayOrder,
        dateIso: schedule.dateIso,
        isHoliday,
        holidayReason: schedule.holidayReason ?? null,
        isWorkingDay,
        periodsPerDay: maxPeriods,
        dayOrderCycleLength: schedule.dayOrderCycleLength ?? config.dayOrderCycleLength,
        timetableConfig: config,
        currentPeriodNumber: isWorkingDay
          ? detectCurrentIstPeriodNumber(classes, new Date(), config)
          : null,
        classes,
        pendingReviews,
        todaySessions,
        lowAttendanceStudents,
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

  const displayName = useMemo(() => {
    if (!hasRealSession) return null;
    return session?.user.fullName.trim() || null;
  }, [hasRealSession, session?.user.fullName]);

  const greetingHeadline = useMemo(() => {
    if (displayName) return `Welcome, ${displayName}`;
    if (isSampleActive) return 'Welcome, Faculty 1';
    return greeting;
  }, [displayName, greeting, isSampleActive]);

  const greetingSubtitle = hasRealSession || isSampleActive ? greeting : 'Hello Campus';

  const visibleClasses = useMemo(
    () => (data?.classes ?? []).slice(0, data?.periodsPerDay ?? CAMPUS_RULES.periodsPerDay),
    [data?.classes, data?.periodsPerDay]
  );
  const currentPeriodNumber = useMemo(() => {
    if (!data) return null;
    if (isSampleActive && data.currentPeriodNumber !== undefined) {
      return data.currentPeriodNumber;
    }
    if (data.isHoliday || data.isWorkingDay === false || data.dayOrder <= 0) return null;
    const config = data.timetableConfig ?? getTemporaryDefaultTimetableConfig();
    return detectCurrentIstPeriodNumber(visibleClasses, now, config);
  }, [data, isSampleActive, visibleClasses, now]);

  const totalPendingSubmissions = useMemo(
    () => (data?.pendingReviews ?? []).reduce((sum, item) => sum + item.pendingCount, 0),
    [data?.pendingReviews]
  );

  const errorMessage =
    query.error instanceof Error && query.error.message
      ? query.error.message
      : 'Unable to reach faculty services.';

  return {
    now,
    displayName,
    greeting,
    greetingHeadline,
    greetingSubtitle,
    isSampleActive,
    isLoading: query.isLoading,
    isRefetching: query.isRefetching && !query.isLoading,
    isError: query.isError,
    errorMessage,
    data,
    unreadNotificationCount: data?.unreadNotificationCount ?? 0,
    visibleClasses,
    currentPeriodNumber,
    totalPendingSubmissions,
    refetch: query.refetch,
  };
}
