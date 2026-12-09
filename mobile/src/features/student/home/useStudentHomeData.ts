import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { CAMPUS_RULES } from '../../../config/campusRules';
import { BackendNotConnectedError } from '../../../repositories/authRepository';
import {
  defaultStudentHomeRepositories,
  type StudentHomeRepositories,
} from '../../../repositories/campusRepositories';
import type { StudentAttendanceOverview, TimetableSlotItem } from '../../../repositories/types';
import { useSessionStore } from '../../../store/sessionStore';
import { useUiStore } from '../../../store/uiStore';
import { getGreetingForHour } from '../../shared/dateFormat';
import type { StudentHomePayload } from './devFixtures';

export { getGreetingForHour };

export function pickNextClassSlot(slots: readonly TimetableSlotItem[]): TimetableSlotItem | null {
  if (slots.length === 0) return null;
  // Deterministic selection: first scheduled period when live clock matching is handled server-side,
  // or slot 2 when slots are ordered chronologically.
  return slots[0] ?? null;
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
      const slots = await repositories.timetable.getSlotsForDayOrder(today.dayOrder);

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
      ]);

      return {
        dayOrder: today.dayOrder,
        dateIso: today.dateIso,
        periodsPerDay,
        slots: slots.slice(0, periodsPerDay),
        attendance,
        assignments,
        announcements,
        unreadNotificationCount: notifications.filter((n) => n.isUnread).length,
      };
    },
  });

  const greeting = useMemo(() => getGreetingForHour(new Date().getHours()), []);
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

  const data = query.data;
  const visibleSlots = useMemo(
    () => (data?.slots ?? []).slice(0, data?.periodsPerDay ?? CAMPUS_RULES.periodsPerDay),
    [data?.periodsPerDay, data?.slots]
  );
  const nextClass = useMemo(() => pickNextClassSlot(visibleSlots), [visibleSlots]);

  const isEmpty = Boolean(
    data &&
    visibleSlots.length === 0 &&
    data.assignments.length === 0 &&
    data.announcements.length === 0 &&
    data.attendance.totalConducted === 0
  );

  const errorMessage =
    query.error instanceof Error && query.error.message
      ? query.error.message
      : 'Unable to reach campus services.';

  return {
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
    unreadNotificationCount: data?.unreadNotificationCount ?? 0,
    visibleSlots,
    nextClass,
    refetch: query.refetch,
  };
}
