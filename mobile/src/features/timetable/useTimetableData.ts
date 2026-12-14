import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { getDayOrderLabels } from '../../config/campusRules';
import { defaultTimetableRepository } from '../../repositories/campusRepositories';
import type {
  DayOrderIndex,
  TimetableRepository,
  TimetableSlotItem,
} from '../../repositories/types';
import { useUiStore } from '../../store/uiStore';
import { extractIstDateString } from '../shared/istClock';
import { useIstLiveClock } from '../shared/useIstLiveClock';
import type { TimetablePayload } from './devFixtures';
import { detectCurrentIstPeriodNumber } from './liveSchedule';
import { getTemporaryDefaultTimetableConfig, normalizeDaySlots } from './slotHelpers';

export type TimetableViewMode = 'day' | 'week';

export const detectCurrentPeriodNumber = detectCurrentIstPeriodNumber;

export function useTimetableData(
  repository: TimetableRepository = defaultTimetableRepository,
  overrideCurrentPeriod?: number | null
) {
  const devSampleEnabled = useUiStore((s) => s.devSampleDataEnabled);
  const isSampleActive = __DEV__ && devSampleEnabled;
  const [viewMode, setViewMode] = useState<TimetableViewMode>('day');
  const [userSelectedDay, setUserSelectedDay] = useState<DayOrderIndex | null>(null);

  const query = useQuery<TimetablePayload>({
    queryKey: ['timetable', isSampleActive ? 'dev-sample' : 'live'],
    queryFn: async () => {
      if (__DEV__ && isSampleActive) {
        // Guarded require inside __DEV__ lets Metro strip devFixtures from release bundles.
        const fixtures = require('./devFixtures') as typeof import('./devFixtures');
        const sample = fixtures.getDevTimetableSample();
        if (sample) return sample;
      }

      const [today, config] = await Promise.all([
        repository.getTodayDayOrder(),
        repository.getTimetableConfig
          ? repository.getTimetableConfig()
          : Promise.resolve(getTemporaryDefaultTimetableConfig()),
      ]);

      const periodsPerDay =
        config.periods.length || getTemporaryDefaultTimetableConfig().periods.length;
      const dayIndices = Array.from(
        { length: config.dayOrderCycleLength },
        (_, index) => index + 1
      );
      const allDaysSlots = await Promise.all(
        dayIndices.map((day) => repository.getSlotsForDayOrder(day))
      );

      const byDayOrder: Record<number, readonly TimetableSlotItem[]> = {};
      dayIndices.forEach((day, idx) => {
        byDayOrder[day] = normalizeDaySlots(allDaysSlots[idx] ?? [], periodsPerDay);
      });

      const isHoliday = Boolean(today.isHoliday);
      const isWorkingDay = !isHoliday && today.isWorkingDay !== false && today.dayOrder > 0;
      const todaySlots = isWorkingDay ? (byDayOrder[today.dayOrder] ?? []) : [];
      return {
        todayDayOrder: today.dayOrder,
        dateIso: today.dateIso,
        isHoliday,
        holidayReason: today.holidayReason ?? null,
        isWorkingDay,
        currentPeriodNumber: isWorkingDay
          ? detectCurrentIstPeriodNumber(todaySlots, new Date(), config)
          : null,
        config,
        byDayOrder,
      };
    },
  });

  const data = query.data;
  const loadedDateStr = extractIstDateString(data?.dateIso);
  const { now } = useIstLiveClock({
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

  const config = useMemo(
    () => data?.config ?? getTemporaryDefaultTimetableConfig(),
    [data?.config]
  );
  const periodsPerDay =
    config.periods.length || getTemporaryDefaultTimetableConfig().periods.length;
  const dayLabels = useMemo(
    () => getDayOrderLabels(config.dayOrderCycleLength),
    [config.dayOrderCycleLength]
  );

  const todayDayOrder = data?.todayDayOrder ?? 1;
  const selectedDayOrder = userSelectedDay ?? (todayDayOrder > 0 ? todayDayOrder : 1);
  const isWorkingDay = data ? !data.isHoliday && data.isWorkingDay !== false && todayDayOrder > 0 : true;

  const activePeriodNumber = useMemo(() => {
    if (overrideCurrentPeriod !== undefined) return overrideCurrentPeriod;
    if (!data || !isWorkingDay) return null;
    if (isSampleActive) return data.currentPeriodNumber;
    const todaySlots = data.byDayOrder[todayDayOrder] ?? [];
    return detectCurrentIstPeriodNumber(todaySlots, now, config);
  }, [overrideCurrentPeriod, data, isWorkingDay, isSampleActive, todayDayOrder, now, config]);

  const selectedDaySlots = useMemo(
    () => normalizeDaySlots(data?.byDayOrder[selectedDayOrder] ?? [], periodsPerDay),
    [data?.byDayOrder, periodsPerDay, selectedDayOrder]
  );

  const totalWeekSlots = useMemo(() => {
    if (!data) return 0;
    return Object.values(data.byDayOrder).reduce((sum, list) => sum + list.length, 0);
  }, [data]);

  const errorMessage =
    query.error instanceof Error && query.error.message
      ? query.error.message
      : 'Unable to reach timetable service.';

  return {
    config,
    periodsPerDay,
    dayLabels,
    viewMode,
    setViewMode,
    todayDayOrder,
    selectedDayOrder,
    setSelectedDayOrder: setUserSelectedDay,
    activePeriodNumber,
    isHoliday: Boolean(data?.isHoliday),
    holidayReason: data?.holidayReason ?? null,
    isWorkingDay,
    selectedDaySlots,
    byDayOrder: data?.byDayOrder ?? {},
    isSampleActive,
    isLoading: query.isLoading,
    isRefetching: query.isRefetching && !query.isLoading,
    isError: query.isError,
    errorMessage,
    isEmpty: Boolean(data && totalWeekSlots === 0 && isWorkingDay),
    refetch: query.refetch,
  };
}
