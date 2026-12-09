import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { CAMPUS_RULES } from '../../../config/campusRules';
import { BackendNotConnectedError } from '../../../repositories/authRepository';
import {
  defaultFacultyHomeRepositories,
  type FacultyHomeRepositories,
} from '../../../repositories/campusRepositories';
import { useSessionStore } from '../../../store/sessionStore';
import { useUiStore } from '../../../store/uiStore';
import { getGreetingForHour } from '../../shared/dateFormat';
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
      const [pendingReviews, announcements, notifications] = await Promise.all([
        optionalList(() => repositories.faculty.getPendingReviews()),
        optionalList(() => repositories.announcements.listAnnouncements()),
        optionalList(() =>
          repositories.announcements.listNotifications
            ? repositories.announcements.listNotifications()
            : Promise.resolve([])
        ),
      ]);

      const maxPeriods = schedule.periodsPerDay ?? CAMPUS_RULES.periodsPerDay;
      return {
        dayOrder: schedule.dayOrder,
        dateIso: schedule.dateIso,
        periodsPerDay: maxPeriods,
        classes: schedule.classes.slice(0, maxPeriods),
        pendingReviews,
        announcements,
        unreadNotificationCount: notifications.filter((n) => n.isUnread).length,
      };
    },
  });

  const greeting = useMemo(() => getGreetingForHour(new Date().getHours()), []);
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

  const data = query.data;
  const visibleClasses = useMemo(
    () => (data?.classes ?? []).slice(0, data?.periodsPerDay ?? CAMPUS_RULES.periodsPerDay),
    [data?.classes, data?.periodsPerDay]
  );
  const activeClass = visibleClasses[0] ?? null;

  const totalPendingSubmissions = useMemo(
    () => (data?.pendingReviews ?? []).reduce((sum, item) => sum + item.pendingCount, 0),
    [data?.pendingReviews]
  );

  const isEmpty = Boolean(
    data &&
    visibleClasses.length === 0 &&
    data.pendingReviews.length === 0 &&
    data.announcements.length === 0
  );

  const errorMessage =
    query.error instanceof Error && query.error.message
      ? query.error.message
      : 'Unable to reach faculty services.';

  return {
    displayName,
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
    visibleClasses,
    activeClass,
    totalPendingSubmissions,
    refetch: query.refetch,
  };
}
