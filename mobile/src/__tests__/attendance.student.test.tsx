import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { CAMPUS_RULES } from '../config/campusRules';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type { AttendanceRepository, StudentAttendanceOverview } from '../repositories/types';
import { StudentAttendanceScreen } from '../screens/student/StudentAttendanceScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderStudentAttendance(
  props: { repository?: AttendanceRepository; isOffline?: boolean } = {},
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
              <StudentAttendanceScreen {...props} />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 6: StudentAttendanceScreen', () => {
  beforeEach(() => {
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('shows skeleton while loading, then error state with retry when backend fails', async () => {
    let rejectOverview!: (err: Error) => void;
    const getStudentOverview = jest.fn(
      () =>
        new Promise<StudentAttendanceOverview>((_, reject) => {
          rejectOverview = reject;
        })
    );
    const repo: AttendanceRepository = {
      getStudentOverview,
      getSessionRoster: jest.fn(),
      submitSessionAttendance: jest.fn(),
    };

    const tree = await renderStudentAttendance({ repository: repo });
    expect(tree.getByTestId('student-attendance-skeleton')).toBeTruthy();

    await act(async () => {
      rejectOverview(new BackendNotConnectedError());
    });
    await waitFor(() => {
      expect(tree.getByTestId('student-attendance-error')).toBeTruthy();
    });

    await fireEvent.press(tree.getByText('Try again'));
    expect(getStudentOverview).toHaveBeenCalledTimes(2);
    await act(async () => {
      rejectOverview(new BackendNotConnectedError());
    });
  });

  it('shows error state with default unconnected repository and never fakes data', async () => {
    const tree = await renderStudentAttendance();
    await waitFor(() => {
      expect(tree.getByTestId('student-attendance-error')).toBeTruthy();
    });
    expect(tree.queryByTestId('student-attendance-content')).toBeNull();
    expect(tree.queryByTestId('sample-data-badge')).toBeNull();
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'renders ring, low-attendance threshold warning, subjects, offline banner, and refresh in %s mode',
    async (mode) => {
      const belowThreshold = Math.max(10, CAMPUS_RULES.lowAttendanceThresholdPercent - 7);
      const getStudentOverview = jest.fn(async () => ({
        overallPercentage: belowThreshold,
        totalAttended: 34,
        totalConducted: 50,
        subjects: [
          {
            courseCode: 'MCA201',
            courseTitle: 'Design & Analysis of Algorithms',
            attendedClasses: 18,
            totalClasses: 20,
            percentage: 90,
          },
          {
            courseCode: 'MCA202',
            courseTitle: 'Database Management Systems',
            attendedClasses: 16,
            totalClasses: 30,
            percentage: belowThreshold,
          },
        ],
      }));
      const repo: AttendanceRepository = {
        getStudentOverview,
        getSessionRoster: jest.fn(),
        submitSessionAttendance: jest.fn(),
      };

      const tree = await renderStudentAttendance({ repository: repo, isOffline: true }, mode);
      await waitFor(() => {
        expect(tree.getByTestId('student-attendance-content')).toBeTruthy();
      });

      expect(tree.getByTestId('student-attendance-offline')).toBeTruthy();
      expect(tree.getByTestId('student-attendance-ring')).toBeTruthy();
      expect(tree.getByTestId('attendance-low-warning-banner')).toBeTruthy();
      expect(tree.getByTestId('subject-attendance-card-MCA201')).toBeTruthy();
      expect(tree.getByTestId('subject-attendance-card-MCA202')).toBeTruthy();
      expect(tree.getByText('90% · OK')).toBeTruthy();
      expect(tree.getByText(`${belowThreshold}% · Low`)).toBeTruthy();
      expect(
        tree.getByText(`Below ${CAMPUS_RULES.lowAttendanceThresholdPercent}% minimum`)
      ).toBeTruthy();

      const scroll = tree.getByTestId('student-attendance-scroll');
      await act(async () => {
        scroll.props.refreshControl.props.onRefresh();
      });
      await waitFor(() => {
        expect(getStudentOverview).toHaveBeenCalledTimes(2);
        expect(scroll.props.refreshControl.props.refreshing).toBe(false);
      });
    }
  );

  it('renders EmptyState when no classes have been conducted yet', async () => {
    const emptyRepo: AttendanceRepository = {
      getStudentOverview: jest.fn(async () => ({
        overallPercentage: 0,
        totalAttended: 0,
        totalConducted: 0,
        subjects: [],
      })),
      getSessionRoster: jest.fn(),
      submitSessionAttendance: jest.fn(),
    };
    const tree = await renderStudentAttendance({ repository: emptyRepo });
    await waitFor(() => {
      expect(tree.getByTestId('student-attendance-empty')).toBeTruthy();
    });
  });
});
