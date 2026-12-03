import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { getDayOrderLabels } from '../../config/campusRules';
import { defaultTimetableRepository } from '../../repositories/campusRepositories';
import type {
  DayOrderIndex,
  TimetableConfig,
  TimetableRepository,
  TimetableSlotItem,
} from '../../repositories/types';
import { useUiStore } from '../../store/uiStore';
import type { TimetablePayload } from './devFixtures';
import {
  getSlotTimeRange,
  getTemporaryDefaultTimetableConfig,
  normalizeDaySlots,
} from './slotHelpers';

export type TimetableViewMode = 'day' | 'week';

function parseMinutes(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function detectCurrentPeriodNumber(
  slots: readonly TimetableSlotItem[],
  now: Date = new Date(),
  config: TimetableConfig = getTemporaryDefaultTimetableConfig()
): number | null {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  for (const slot of slots) {
    const range = getSlotTimeRange(slot, config);
    const start = parseMinutes(range.startTime);
    const end = parseMinutes(range.endTime);
    if (start !== null && end !== null && nowMinutes >= start && nowMinutes <= end) {
      return slot.periodNumber;
    }
  }
  return null;
}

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

      const todaySlots = byDayOrder[today.dayOrder] ?? [];
      return {
        todayDayOrder: today.dayOrder,
        currentPeriodNumber: detectCurrentPeriodNumber(todaySlots, new Date(), config),
        config,
        byDayOrder,
      };
    },
  });

  const data = query.data;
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
  const selectedDayOrder = userSelectedDay ?? todayDayOrder;
  const activePeriodNumber =
    overrideCurrentPeriod !== undefined
      ? overrideCurrentPeriod
      : (data?.currentPeriodNumber ?? null);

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
    selectedDaySlots,
    byDayOrder: data?.byDayOrder ?? {},
    isSampleActive,
    isLoading: query.isLoading,
    isRefetching: query.isRefetching && !query.isLoading,
    isError: query.isError,
    errorMessage,
    isEmpty: Boolean(data && totalWeekSlots === 0),
    refetch: query.refetch,
  };
}
