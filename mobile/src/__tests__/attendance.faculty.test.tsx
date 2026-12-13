import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { CAMPUS_RULES } from '../config/campusRules';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type { AttendanceRepository, FacultyAttendanceRosterRow } from '../repositories/types';
import { FacultyAttendanceScreen } from '../screens/faculty/FacultyAttendanceScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function makeRoster(): readonly FacultyAttendanceRosterRow[] {
  return [
    { studentId: 's1', rollNumber: '25MCA01', fullName: 'Aarav Menon', status: 'absent' },
    { studentId: 's2', rollNumber: '25MCA02', fullName: 'Bhavana Nair', status: 'present' },
  ];
}

function renderFacultyAttendance(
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
              <FacultyAttendanceScreen
                attendanceRepository={props.repository}
                isOffline={props.isOffline}
              />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 6: FacultyAttendanceScreen', () => {
  beforeEach(() => {
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('shows skeleton while loading, then error state with retry when backend fails', async () => {
    let rejectRoster!: (err: Error) => void;
    const getSessionRoster = jest.fn(
      () =>
        new Promise<{
          sessionId: string;
          editableUntilIso: string;
          rows: readonly FacultyAttendanceRosterRow[];
        }>((_, reject) => {
          rejectRoster = reject;
        })
    );
    const repo: AttendanceRepository = {
      getStudentOverview: jest.fn(),
      getSessionRoster,
      submitSessionAttendance: jest.fn(),
    };

    const tree = await renderFacultyAttendance({ repository: repo });
    expect(tree.getByTestId('faculty-attendance-skeleton')).toBeTruthy();

    await act(async () => {
      rejectRoster(new BackendNotConnectedError());
    });
    await waitFor(() => {
      expect(tree.getByTestId('faculty-attendance-error')).toBeTruthy();
    });
    await fireEvent.press(tree.getByText('Try again'));
    expect(getSessionRoster).toHaveBeenCalledTimes(2);
    await act(async () => {
      rejectRoster(new BackendNotConnectedError());
    });
  });

  it('shows error state with default unconnected repository and never fakes data', async () => {
    const tree = await renderFacultyAttendance();
    await waitFor(() => {
      expect(tree.getByTestId('faculty-attendance-error')).toBeTruthy();
    });
    expect(tree.queryByTestId('faculty-attendance-content')).toBeNull();
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'supports All Present bulk action, individual status toggle, offline banner, and pull-to-refresh in %s mode',
    async (mode) => {
      const getSessionRoster = jest.fn(async () => ({
        sessionId: 'sess-101',
        editableUntilIso: '2026-12-01T20:00:00Z',
        rows: makeRoster(),
      }));
      const submitSessionAttendance = jest.fn(async () => undefined);
      const repo: AttendanceRepository = {
        getStudentOverview: jest.fn(),
        getSessionRoster,
        submitSessionAttendance,
      };

      const tree = await renderFacultyAttendance({ repository: repo, isOffline: true }, mode);
      await waitFor(() => {
        expect(tree.getByTestId('faculty-attendance-content')).toBeTruthy();
      });

      expect(tree.getByTestId('faculty-attendance-offline')).toBeTruthy();
      expect(
        tree.getByText(`EDIT WINDOW · ${CAMPUS_RULES.attendanceEditWindowHours}H`)
      ).toBeTruthy();
      expect(tree.getByText('P: 1')).toBeTruthy();
      expect(tree.getByText('A: 1')).toBeTruthy();

      await fireEvent.press(
        within(tree.getByTestId('attendance-toggle-s2')).getByLabelText('Late')
      );
      expect(tree.getByText('P: 0')).toBeTruthy();
      expect(tree.getByText('L: 1')).toBeTruthy();
      expect(tree.getByTestId('attendance-unsaved-badge')).toBeTruthy();

      expect(tree.getByText('All present')).toBeTruthy();
      await fireEvent.press(tree.getByTestId('mark-all-present-btn'));
      expect(tree.getByText('P: 2')).toBeTruthy();
      expect(tree.getByText('A: 0')).toBeTruthy();

      await fireEvent.press(tree.getByTestId('submit-attendance-btn'));
      await waitFor(() => {
        expect(tree.getByTestId('attendance-submit-success')).toBeTruthy();
      });
      expect(tree.queryByTestId('attendance-unsaved-badge')).toBeNull();
      expect(submitSessionAttendance).toHaveBeenCalledWith('sess-101', [
        { studentId: 's1', status: 'present' },
        { studentId: 's2', status: 'present' },
      ]);

      const scroll = tree.getByTestId('faculty-attendance-scroll');
      await act(async () => {
        scroll.props.refreshControl.props.onRefresh();
      });
      await waitFor(() => {
        expect(getSessionRoster).toHaveBeenCalledTimes(2);
        expect(scroll.props.refreshControl.props.refreshing).toBe(false);
      });
    }
  );

  it('surfaces Server not connected error on submit and prevents double-tap duplicate requests', async () => {
    let rejectSubmit!: (err: Error) => void;
    const submitSessionAttendance = jest.fn(
      () =>
        new Promise<void>((_, reject) => {
          rejectSubmit = reject;
        })
    );
    const repo: AttendanceRepository = {
      getStudentOverview: jest.fn(),
      getSessionRoster: jest.fn(async () => ({
        sessionId: 'sess-101',
        editableUntilIso: '2026-12-01T20:00:00Z',
        rows: makeRoster(),
      })),
      submitSessionAttendance,
    };

    const tree = await renderFacultyAttendance({ repository: repo });
    await waitFor(() => {
      expect(tree.getByTestId('submit-attendance-btn')).toBeTruthy();
    });

    await fireEvent.press(tree.getByTestId('mark-all-present-btn'));
    expect(tree.getByText('P: 2')).toBeTruthy();
    expect(tree.getByText('A: 0')).toBeTruthy();
    expect(tree.getByTestId('attendance-unsaved-badge')).toBeTruthy();

    await fireEvent.press(tree.getByTestId('submit-attendance-btn'));
    await waitFor(() => {
      expect(submitSessionAttendance).toHaveBeenCalledTimes(1);
    });
    await fireEvent.press(tree.getByTestId('submit-attendance-btn'));
    expect(submitSessionAttendance).toHaveBeenCalledTimes(1);

    await act(async () => {
      rejectSubmit(new BackendNotConnectedError());
    });
    await waitFor(() => {
      expect(tree.getByTestId('attendance-submit-error')).toBeTruthy();
    });
    expect(tree.queryByTestId('attendance-submit-success')).toBeNull();
    // Keeps unsaved entries intact when backend fails
    expect(tree.getByText('P: 2')).toBeTruthy();
    expect(tree.getByText('A: 0')).toBeTruthy();
    expect(tree.getByTestId('attendance-unsaved-badge')).toBeTruthy();
  });

  it('renders EmptyState when roster has zero enrolled students', async () => {
    const emptyRepo: AttendanceRepository = {
      getStudentOverview: jest.fn(),
      getSessionRoster: jest.fn(async () => ({
        sessionId: 'sess-empty',
        editableUntilIso: '2026-12-01T20:00:00Z',
        rows: [],
      })),
      submitSessionAttendance: jest.fn(),
    };
    const tree = await renderFacultyAttendance({ repository: emptyRepo });
    await waitFor(() => {
      expect(tree.getByTestId('faculty-attendance-empty')).toBeTruthy();
    });

  });
});
