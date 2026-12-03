import { useQuery } from '@tanstack/react-query';

import { CAMPUS_RULES } from '../../config/campusRules';
import { defaultAttendanceRepository } from '../../repositories/campusRepositories';
import type { AttendanceRepository, StudentAttendanceOverview } from '../../repositories/types';
import { useUiStore } from '../../store/uiStore';

/**
 * Fetches student overall and per-subject attendance via AttendanceRepository.
 * In __DEV__, returns guarded dev fixtures only when `devSampleDataEnabled` is toggled on.
 */
export function useStudentAttendance(
  repository: AttendanceRepository = defaultAttendanceRepository
) {
  const devSampleEnabled = useUiStore((s) => s.devSampleDataEnabled);
  const isSampleActive = __DEV__ && devSampleEnabled;

  const query = useQuery<StudentAttendanceOverview>({
    queryKey: [
      'attendance',
      'student',
      CAMPUS_RULES.lowAttendanceThresholdPercent,
      isSampleActive ? 'dev-sample' : 'live',
    ],
    queryFn: async () => {
      if (__DEV__ && isSampleActive) {
        // Guarded require inside __DEV__ lets Metro strip devFixtures from release bundles.
        const fixtures = require('./devFixtures') as typeof import('./devFixtures');
        const sample = fixtures.getDevStudentAttendanceSample();
        if (sample) return sample;
      }
      return repository.getStudentOverview();
    },
  });

  const data = query.data;
  const threshold = data?.thresholdPercent ?? CAMPUS_RULES.lowAttendanceThresholdPercent;
  const lowSubjectsCount = data
    ? data.subjects.filter((subj) => subj.percentage < threshold).length
    : 0;

  const isEmpty = Boolean(data && data.totalConducted === 0 && data.subjects.length === 0);

  const errorMessage =
    query.error instanceof Error && query.error.message
      ? query.error.message
      : 'Unable to reach attendance service.';

  return {
    data,
    threshold,
    lowSubjectsCount,
    isSampleActive,
    isLoading: query.isLoading,
    isRefetching: query.isRefetching && !query.isLoading,
    isError: query.isError,
    errorMessage,
    isEmpty,
    refetch: query.refetch,
  };
}
