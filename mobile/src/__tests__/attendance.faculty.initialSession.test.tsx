import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import type { AttendanceRepository, FacultyAttendanceRosterRow } from '../repositories/types';
import { FacultyAttendanceScreen } from '../screens/faculty/FacultyAttendanceScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

describe('Faculty attendance initial session route', () => {
  beforeEach(() => useUiStore.setState({ devSampleDataEnabled: false }));

  it('loads the requested session and presents its locked roster read-only', async () => {
    const rows: readonly FacultyAttendanceRosterRow[] = [
      { studentId: 's1', rollNumber: 'R1', fullName: 'Student One', status: 'present' },
    ];
    const getSessionRoster = jest.fn(async (sessionId: string) => ({
      sessionId,
      editableUntilIso: '2026-12-01T08:00:00Z',
      isSubmitted: true,
      isEditable: false,
      rows,
    }));
    const repository: AttendanceRepository = {
      getStudentOverview: jest.fn(),
      getTodaySessions: jest.fn(async () => [
        {
          sessionId: 'slot-one::2026-12-01',
          slotId: 'slot-one',
          courseCode: 'CS101',
          courseTitle: 'Algorithms',
          periodLabel: 'P1',
          isSubmitted: false,
          isEditable: true,
        },
        {
          sessionId: 'slot-two::2026-12-01',
          slotId: 'slot-two',
          courseCode: 'CS102',
          courseTitle: 'Compilers',
          periodLabel: 'P2',
          isSubmitted: true,
          isEditable: false,
        },
      ]),
      getSessionRoster,
      submitSessionAttendance: jest.fn(),
    };
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const tree = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <QueryClientProvider client={client}>
          <ThemeProvider initialMode="light">
            <ToastProvider>
              <NavigationContainer>
                <FacultyAttendanceScreen
                  attendanceRepository={repository}
                  route={{ params: { initialSessionId: 'slot-two::2026-12-01' } }}
                />
              </NavigationContainer>
            </ToastProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    );

    await waitFor(() => expect(tree.getByTestId('faculty-attendance-content')).toBeTruthy());
    expect(getSessionRoster).toHaveBeenCalledWith('slot-two::2026-12-01');
    expect(tree.getAllByText('Locked').length).toBeGreaterThan(0);
    expect(tree.queryByTestId('submit-attendance-btn')).toBeNull();
    const statusOptions = tree.getAllByRole('radio');
    expect(statusOptions).toHaveLength(4);
    expect(statusOptions.every((option) => option.props.accessibilityState?.disabled)).toBe(true);
    expect(tree.getByTestId('roster-row-s1')).toBeTruthy();
  });
});
