import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { CAMPUS_RULES } from '../config/campusRules';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type { TimetableRepository } from '../repositories/types';
import { StudentTimetableScreen } from '../screens/student/StudentTimetableScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderTimetable(
  props: {
    repository?: TimetableRepository;
    isOffline?: boolean;
    overrideCurrentPeriod?: number | null;
  } = {},
  mode: ThemeMode = 'light'
) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <QueryClientProvider client={client}>
        <ThemeProvider initialMode={mode}>
          <ToastProvider>
            <NavigationContainer>
              <StudentTimetableScreen {...props} />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 5: TimetableScreen', () => {
  beforeEach(() => {
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('shows skeleton while loading, then error state with retry when backend fails', async () => {
    let rejectDayOrder!: (err: Error) => void;
    const getTodayDayOrder = jest.fn(
      () =>
        new Promise<{ dayOrder: number; dateIso: string }>((_, reject) => {
          rejectDayOrder = reject;
        })
    );
    const repo: TimetableRepository = {
      getTodayDayOrder,
      getSlotsForDayOrder: jest.fn(async () => []),
    };

    const tree = await renderTimetable({ repository: repo });
    expect(tree.getByTestId('timetable-skeleton')).toBeTruthy();

    await act(async () => {
      rejectDayOrder(new BackendNotConnectedError());
    });
    await waitFor(() => {
      expect(tree.getByTestId('timetable-error')).toBeTruthy();
    });
    await fireEvent.press(tree.getByText('Try again'));
    expect(getTodayDayOrder).toHaveBeenCalledTimes(2);
    await act(async () => {
      rejectDayOrder(new BackendNotConnectedError());
    });
  });

  it('shows error state with default unconnected repository and never fakes data', async () => {
    const tree = await renderTimetable();
    await waitFor(() => {
      expect(tree.getByTestId('timetable-error')).toBeTruthy();
    });
    expect(tree.queryByTestId('timetable-day-view')).toBeNull();
    expect(tree.queryByTestId('sample-data-badge')).toBeNull();
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'renders Day & Week views, dynamic breaks, current-slot highlight, refresh, and offline banner in %s mode',
    async (mode) => {
      const getTodayDayOrder = jest.fn(async () => ({
        dayOrder: 2,
        dateIso: '2026-12-01T10:00:00Z',
      }));
      const repo: TimetableRepository = {
        getTodayDayOrder,
        getSlotsForDayOrder: jest.fn(async (dayOrder) =>
          Array.from({ length: CAMPUS_RULES.periodsPerDay + 2 }, (_, idx) => ({
            id: `d${dayOrder}-p${idx + 1}`,
            dayOrder,
            periodNumber: idx + 1,
            startTime: `0${idx + 8}:00`,
            endTime: `0${idx + 8}:50`,
            courseCode: `CS30${idx + 1}`,
            courseTitle: `Course ${idx + 1} (D${dayOrder})`,
            room: `LH-${101 + idx}`,
            instructorName: 'Dr. Rao',
          }))
        ),
      };

      const tree = await renderTimetable(
        { repository: repo, isOffline: true, overrideCurrentPeriod: 2 },
        mode
      );

      await waitFor(() => {
        expect(tree.getByTestId('timetable-day-view')).toBeTruthy();
      });

      expect(tree.getByTestId('timetable-offline')).toBeTruthy();
      expect(
        tree.getByTestId(`timetable-day-pill-${CAMPUS_RULES.dayOrderCycleLength}`)
      ).toBeTruthy();
      expect(tree.getByText('Live')).toBeTruthy();
      expect(tree.queryByTestId(`timetable-slot-p${CAMPUS_RULES.periodsPerDay + 1}`)).toBeNull();

      for (const br of CAMPUS_RULES.breakAfterPeriods) {
        expect(tree.getByTestId(`timetable-break-after-${br.afterPeriod}`)).toBeTruthy();
        expect(tree.getByText(br.label)).toBeTruthy();
      }

      // Switch to Week view and verify all cycle days render, then drill into Day 3
      await fireEvent.press(tree.getByLabelText('Week'));
      expect(tree.getByTestId('timetable-week-view')).toBeTruthy();
      expect(
        tree.getByTestId(`timetable-week-day-${CAMPUS_RULES.dayOrderCycleLength}`)
      ).toBeTruthy();

      await fireEvent.press(tree.getByTestId('timetable-week-day-3'));
      expect(tree.getByTestId('timetable-day-view')).toBeTruthy();
      expect(tree.getByText('Course 1 (D3)')).toBeTruthy();

      const scroll = tree.getByTestId('timetable-scroll');
      await act(async () => {
        scroll.props.refreshControl.props.onRefresh();
      });
      await waitFor(() => {
        expect(getTodayDayOrder).toHaveBeenCalledTimes(2);
        expect(scroll.props.refreshControl.props.refreshing).toBe(false);
      });
    }
  );

  it('renders EmptyState when no periods are scheduled across the cycle', async () => {
    const emptyRepo: TimetableRepository = {
      getTodayDayOrder: jest.fn(async () => ({ dayOrder: 1, dateIso: '2026-12-01T09:00:00Z' })),
      getSlotsForDayOrder: jest.fn(async () => []),
    };
    const tree = await renderTimetable({ repository: emptyRepo });
    await waitFor(() => {
      expect(tree.getByTestId('timetable-empty')).toBeTruthy();
    });
  });
});
