import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor, within } from '@testing-library/react-native';
import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { getIstNowParts } from '../features/shared/istClock';
import { useIstLiveClock } from '../features/shared/useIstLiveClock';
import type { FacultyHomeRepositories, StudentHomeRepositories } from '../repositories/campusRepositories';
import { realTimetableRepository } from '../repositories/timetableApiRepository';
import type { TimetableConfig } from '../repositories/types';
import { FacultyHomeScreen } from '../screens/faculty/FacultyHomeScreen';
import { StudentHomeScreen } from '../screens/student/StudentHomeScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return { ...actual, useNavigation: () => ({ navigate: jest.fn() }) };
});

const SAFE_METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 16 } };

const CUSTOM_CFG: TimetableConfig = {
  dayOrderCycleLength: 5,
  periods: [
    { periodNumber: 1, startTime: '09:00', endTime: '09:50' },
    { periodNumber: 2, startTime: '09:50', endTime: '10:40' },
    { periodNumber: 3, startTime: '11:00', endTime: '11:50' },
  ],
  breaks: [{ afterPeriod: 2, label: 'Lunch Break', durationLabel: '20 min', startTime: '10:40', endTime: '11:00' }],
};

function makeRepos(
  getTodayDayOrder: jest.Mock,
  config: TimetableConfig = CUSTOM_CFG
): StudentHomeRepositories {
  return {
    timetable: {
      getTodayDayOrder,
      getTimetableConfig: jest.fn(async () => config),
      getSlotsForDayOrder: jest.fn(async (dayOrder) =>
        dayOrder === 2
          ? [
              { id: 'p1', dayOrder: 2, periodNumber: 1, startTime: '09:00', endTime: '09:50', courseTitle: 'Algorithms', room: 'R1', instructorName: 'Dr. Rao' },
              { id: 'p2', dayOrder: 2, periodNumber: 2, startTime: '09:50', endTime: '10:40', courseTitle: 'DBMS Lab', room: 'L2', substitute: true, substituteFacultyName: 'Dr. Meera Sen' },
              { id: 'p3', dayOrder: 2, periodNumber: 3, startTime: '11:00', endTime: '11:50', courseTitle: 'Networks', room: 'R3', instructorName: 'Prof. Iyer' },
            ]
          : [{ id: 'd3-p1', dayOrder: 3, periodNumber: 1, startTime: '09:00', endTime: '09:50', courseTitle: 'Distributed Systems', room: 'R9', instructorName: 'Dr. Sen' }]
      ),
    },
    attendance: {
      getStudentOverview: jest.fn(async () => ({ overallPercentage: 85, totalAttended: 17, totalConducted: 20, subjects: [] })),
      getSessionRoster: jest.fn(),
      submitSessionAttendance: jest.fn(),
    },
    assignments: { listAssignments: jest.fn(async () => []) },
    announcements: { listAnnouncements: jest.fn(async () => []), markAsRead: jest.fn() },
  };
}

function renderStudentHome(repos: StudentHomeRepositories) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  return render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <QueryClientProvider client={client}>
        <ThemeProvider initialMode="light">
          <ToastProvider>
            <StudentHomeScreen repositories={repos} />
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase 2B Student Home Live Class Transitions, AppState, Date Rollover & Cleanup', () => {
  beforeEach(() => {
    useUiStore.setState({ devSampleDataEnabled: false });
    useSessionStore.setState({
      session: { accessToken: 'tok', user: { id: 's1', fullName: 'Ananya Rao', email: 'a@campus.edu', role: 'student', department: 'CS' } },
      isDevPreview: false,
    });
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('transitions automatically across P1 -> P2 (Substitute) -> Break -> No Live Class without polling, and cleans up timers/listeners', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-14T09:49:30+05:30'));
    const removeSpy = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: removeSpy } as unknown as ReturnType<typeof AppState.addEventListener>);

    const scheduledIds: unknown[] = [];
    const origSetTimeout = globalThis.setTimeout;
    const setSpy = jest.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: (...a: unknown[]) => void, ms?: number, ...args: unknown[]) => {
      const id = origSetTimeout(fn, ms, ...args);
      if (ms && ms >= 10_000) scheduledIds.push(id);
      return id;
    }) as typeof setTimeout);
    const clearSpy = jest.spyOn(globalThis, 'clearTimeout');

    const onForeground = jest.fn();
    function ClockProbe() {
      useIstLiveClock({ onForeground });
      return null;
    }
    const probe = await render(<ClockProbe />);
    expect(scheduledIds).toHaveLength(1);
    await probe.unmount();
    expect(removeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledWith(scheduledIds[0]);
    setSpy.mockRestore();
    clearSpy.mockRestore();

    const getTodayDayOrder = jest.fn(async () => ({ dayOrder: 2, dateIso: '2026-12-14' }));
    const tree = await renderStudentHome(makeRepos(getTodayDayOrder));

    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(tree.getByTestId('home-live-status-tag')).toBeTruthy();
    expect(tree.getByText('LIVE · P1')).toBeTruthy();
    expect(tree.getByText('5-day cycle · 3 periods')).toBeTruthy();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(35_000);
    });
    expect(tree.getByText('LIVE · P2')).toBeTruthy();
    expect(tree.getByText('Substitute: Dr. Meera Sen')).toBeTruthy();
    expect(getTodayDayOrder).toHaveBeenCalledTimes(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(50 * 60_000);
    });
    expect(tree.getByText('BREAK')).toBeTruthy();
    expect(tree.getByText('Lunch Break')).toBeTruthy();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(70 * 60_000);
    });
    expect(tree.getByText('NO LIVE CLASS')).toBeTruthy();
    expect(tree.getByText('No Live Class')).toBeTruthy();
    expect(tree.getByText('All classes completed')).toBeTruthy();

    await tree.unmount();
  });

  it('refreshes on foreground AppState transition and handles midnight date rollover + calendar holiday payload', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-14T09:15:00+05:30'));
    let appStateHandler: ((s: AppStateStatus) => void) | null = null;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      appStateHandler = handler;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });

    let currentDay = { dayOrder: 2, dateIso: '2026-12-14', isHoliday: false, holidayReason: null as string | null, isWorkingDay: true };
    const getTodayDayOrder = jest.fn(async () => currentDay);
    const tree = await renderStudentHome(makeRepos(getTodayDayOrder));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(tree.getByText('LIVE · P1')).toBeTruthy();

    await act(async () => {
      appStateHandler?.('background');
    });
    jest.setSystemTime(new Date('2026-12-15T09:15:00+05:30'));
    currentDay = { dayOrder: 3, dateIso: '2026-12-15', isHoliday: false, holidayReason: null, isWorkingDay: true };

    await act(async () => {
      appStateHandler?.('active');
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(tree.getAllByText('Distributed Systems')).toHaveLength(2);
    expect(getTodayDayOrder).toHaveBeenCalledTimes(2);
    await tree.unmount();
  });

  it('maps calendar holiday response in realTimetableRepository without throwing', async () => {
    const origFetch = globalThis.fetch;
    const prevApiUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://192.168.1.50:4000';
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ calendarDay: { date: '2026-12-16', dayOrder: null, isHoliday: true, holidayReason: 'Pongal' } }),
    })) as unknown as typeof fetch;
    try {
      await expect(realTimetableRepository.getTodayDayOrder()).resolves.toEqual({
        dayOrder: 0,
        dateIso: '2026-12-16',
        isHoliday: true,
        holidayReason: 'Pongal',
        isWorkingDay: false,
      });
    } finally {
      globalThis.fetch = origFetch;
      if (prevApiUrl === undefined) {
        delete process.env.EXPO_PUBLIC_API_BASE_URL;
      } else {
        process.env.EXPO_PUBLIC_API_BASE_URL = prevApiUrl;
      }
    }
  });

  it('renders declared academic holiday cleanly on Student Home without ErrorState', async () => {
    const holidayGetToday = jest.fn(async () => ({
      dayOrder: 0,
      dateIso: getIstNowParts().dateStr,
      isHoliday: true,
      holidayReason: 'Pongal',
      isWorkingDay: false,
    }));
    const tree = await renderStudentHome(makeRepos(holidayGetToday));
    await waitFor(() => expect(tree.getByTestId('student-home-content')).toBeTruthy());
    expect(tree.getByTestId('home-live-status-tag')).toBeTruthy();
    expect(tree.getByText('HOLIDAY')).toBeTruthy();
    expect(tree.getByText('No Live Class')).toBeTruthy();
    expect(tree.getByText('Academic holiday')).toBeTruthy();
    expect(tree.getByText('Holiday: Pongal')).toBeTruthy();
    expect(tree.queryByTestId('student-home-error')).toBeNull();
    await tree.unmount();
  });

  it('updates Faculty Home live period badge automatically across period boundary via shared IST clock', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-14T09:49:30+05:30'));
    const facultyRepos: FacultyHomeRepositories = {
      faculty: {
        getTodaySchedule: jest.fn(async () => ({
          dayOrder: 2,
          dateIso: '2026-12-14',
          timetableConfig: CUSTOM_CFG,
          classes: [
            { id: 'f1', dayOrder: 2, periodNumber: 1, startTime: '09:00', endTime: '09:50', courseTitle: 'Algorithms', room: 'R1' },
            { id: 'f2', dayOrder: 2, periodNumber: 2, startTime: '09:50', endTime: '10:40', courseTitle: 'DBMS', room: 'R2' },
          ],
        })),
        getPendingReviews: jest.fn(async () => []),
      },
      attendance: { getTodaySessions: jest.fn(async () => []), getLowAttendanceStudents: jest.fn(async () => []) },
      announcements: { listAnnouncements: jest.fn(async () => []), markAsRead: jest.fn() },
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const tree = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <QueryClientProvider client={client}>
          <ThemeProvider initialMode="light">
            <ToastProvider>
              <FacultyHomeScreen repositories={facultyRepos} />
            </ToastProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(tree.getByTestId('faculty-class-slot-f1')).toBeTruthy();
    expect(within(tree.getByTestId('faculty-class-slot-f1')).getByText('Live')).toBeTruthy();
    expect(within(tree.getByTestId('faculty-class-slot-f2')).queryByText('Live')).toBeNull();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(35_000);
    });
    expect(within(tree.getByTestId('faculty-class-slot-f1')).queryByText('Live')).toBeNull();
    expect(within(tree.getByTestId('faculty-class-slot-f2')).getByText('Live')).toBeTruthy();
    await tree.unmount();
  });
});
