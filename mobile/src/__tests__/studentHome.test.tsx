import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { CAMPUS_RULES } from '../config/campusRules';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type { StudentHomeRepositories } from '../repositories/campusRepositories';
import { StudentHomeScreen } from '../screens/student/StudentHomeScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderStudentHome(
  props: { repositories?: StudentHomeRepositories; isOffline?: boolean } = {},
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
              <StudentHomeScreen {...props} />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 3: StudentHomeScreen', () => {
  beforeEach(() => {
    useUiStore.setState({ devSampleDataEnabled: false });
    useSessionStore.setState({
      session: {
        accessToken: 'tok',
        user: {
          id: 's1',
          fullName: 'Ananya Rao',
          email: 'ananya@hellocampus.edu',
          role: 'student',
          department: 'CSE',
        },
      },
      isDevPreview: false,
    });
  });

  it('shows skeleton while loading, then Server not connected error state with retry', async () => {
    let rejectDayOrder!: (err: Error) => void;
    const getTodayDayOrder = jest.fn(
      () =>
        new Promise<{ dayOrder: number; dateIso: string }>((_, reject) => {
          rejectDayOrder = reject;
        })
    );
    const pendingRepos: StudentHomeRepositories = {
      timetable: { getTodayDayOrder, getSlotsForDayOrder: jest.fn(async () => []) },
      attendance: {
        getStudentOverview: jest.fn(async () => ({
          overallPercentage: 0,
          totalAttended: 0,
          totalConducted: 0,
          subjects: [],
        })),
        getSessionRoster: jest.fn(),
        submitSessionAttendance: jest.fn(),
      },
      assignments: { listAssignments: jest.fn(async () => []) },
      announcements: { listAnnouncements: jest.fn(async () => []), markAsRead: jest.fn() },
    };

    const tree = await renderStudentHome({ repositories: pendingRepos });
    expect(tree.getByTestId('student-home-skeleton')).toBeTruthy();

    rejectDayOrder(new BackendNotConnectedError());
    await waitFor(() => {
      expect(tree.getByTestId('student-home-error')).toBeTruthy();
    });
    expect(tree.getByText('Could not load your campus home')).toBeTruthy();
    expect(tree.queryByTestId('sample-data-badge')).toBeNull();

    await fireEvent.press(tree.getByText('Try again'));
    expect(getTodayDayOrder).toHaveBeenCalledTimes(2);
  });

  it('shows error state with default unconnected repositories and never shows sample data as real', async () => {
    const tree = await renderStudentHome();
    await waitFor(() => {
      expect(tree.getByTestId('student-home-error')).toBeTruthy();
    });
    expect(tree.queryByTestId('sample-data-badge')).toBeNull();
    expect(tree.queryByTestId('student-home-content')).toBeNull();
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'renders repository data using CAMPUS_RULES, pull-to-refresh, and offline banner in %s mode',
    async (mode) => {
      const slotsOverLimit = Array.from({ length: CAMPUS_RULES.periodsPerDay + 3 }, (_, i) => ({
        id: `s-${i + 1}`,
        dayOrder: 2,
        periodNumber: i + 1,
        startTime: `0${i + 8}:00`,
        endTime: `0${i + 8}:50`,
        courseCode: `CS30${i + 1}`,
        courseTitle: `Course ${i + 1}`,
        room: `LH-${100 + i}`,
        instructorName: 'Prof. Iyer',
      }));

      const getTodayDayOrder = jest.fn(async () => ({
        dayOrder: 2,
        dateIso: '2026-11-30T09:00:00Z',
      }));

      const repos: StudentHomeRepositories = {
        timetable: {
          getTodayDayOrder,
          getSlotsForDayOrder: jest.fn(async () => slotsOverLimit),
        },
        attendance: {
          getStudentOverview: jest.fn(async () => ({
            overallPercentage: CAMPUS_RULES.lowAttendanceThresholdPercent - 5,
            totalAttended: 35,
            totalConducted: 50,
            subjects: [
              {
                courseCode: 'CS301',
                courseTitle: 'Course 1',
                attendedClasses: 14,
                totalClasses: 20,
                percentage: CAMPUS_RULES.lowAttendanceThresholdPercent - 5,
              },
            ],
          })),
          getSessionRoster: jest.fn(),
          submitSessionAttendance: jest.fn(),
        },
        assignments: {
          listAssignments: jest.fn(async () => [
            {
              id: 'a1',
              courseCode: 'CS301',
              courseTitle: 'Course 1',
              title: 'Lab 1 Report',
              description: 'PDF',
              dueAtIso: '2026-12-03T12:00:00Z',
              status: 'pending' as const,
            },
          ]),
        },
        announcements: {
          listAnnouncements: jest.fn(async () => [
            {
              id: 'n1',
              title: 'Exam Notice',
              body: 'Check schedule',
              category: 'exam' as const,
              priority: 'high' as const,
              publishedAtIso: '2026-11-30T08:00:00Z',
              isUnread: true,
            },
          ]),
          markAsRead: jest.fn(),
        },
      };

      const tree = await renderStudentHome({ repositories: repos, isOffline: true }, mode);
      await waitFor(() => {
        expect(tree.getByTestId('student-home-content')).toBeTruthy();
      });

      expect(tree.getByText('Hi, Ananya')).toBeTruthy();
      expect(tree.getByTestId('student-home-offline')).toBeTruthy();
      expect(tree.getByTestId(`home-day-pill-${CAMPUS_RULES.dayOrderCycleLength}`)).toBeTruthy();
      expect(tree.getByText(`Below ${CAMPUS_RULES.lowAttendanceThresholdPercent}%`)).toBeTruthy();
      expect(tree.getByText('Lab 1 Report')).toBeTruthy();
      expect(tree.getByText('Exam Notice')).toBeTruthy();
      expect(tree.queryByTestId('sample-data-badge')).toBeNull();
      expect(tree.queryByText(`P${CAMPUS_RULES.periodsPerDay + 1} ·`)).toBeNull();

      const scroll = tree.getByTestId('student-home-scroll');
      scroll.props.refreshControl.props.onRefresh();
      await waitFor(() => {
        expect(getTodayDayOrder).toHaveBeenCalledTimes(2);
      });
    }
  );

  it('renders EmptyState when all repository lists are empty', async () => {
    const emptyRepos: StudentHomeRepositories = {
      timetable: {
        getTodayDayOrder: jest.fn(async () => ({ dayOrder: 1, dateIso: '2026-11-30T09:00:00Z' })),
        getSlotsForDayOrder: jest.fn(async () => []),
      },
      attendance: {
        getStudentOverview: jest.fn(async () => ({
          overallPercentage: 0,
          totalAttended: 0,
          totalConducted: 0,
          subjects: [],
        })),
        getSessionRoster: jest.fn(),
        submitSessionAttendance: jest.fn(),
      },
      assignments: { listAssignments: jest.fn(async () => []) },
      announcements: { listAnnouncements: jest.fn(async () => []), markAsRead: jest.fn() },
    };

    const tree = await renderStudentHome({ repositories: emptyRepos });
    await waitFor(() => {
      expect(tree.getByTestId('student-home-empty')).toBeTruthy();
    });
  });
});
