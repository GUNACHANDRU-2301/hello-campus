import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { defaultAttendanceRepository } from '../repositories/campusRepositories';
import { FacultyAttendanceScreen } from '../screens/faculty/FacultyAttendanceScreen';
import { StudentAttendanceScreen } from '../screens/student/StudentAttendanceScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <QueryClientProvider client={client}>
        <ThemeProvider initialMode="light">
          <ToastProvider>
            <NavigationContainer>{ui}</NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Mobile B4a live AttendanceRepository & Screen wiring', () => {
  const prevApiUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://192.168.1.50:4000';
    useUiStore.setState({ devSampleDataEnabled: false, isServerWakingUp: false });
    useSessionStore.setState({
      session: {
        accessToken: 'tok-live',
        user: {
          id: 'u-1',
          fullName: 'Sam User',
          email: 'sam@campus.edu',
          role: 'student',
          department: 'CS',
        },
      },
      isDevPreview: false,
    });
  });

  afterEach(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = prevApiUrl;
    globalThis.fetch = originalFetch;
  });

  it('loads student summary from /attendance/me/summary and uses backend thresholdPercent', async () => {
    globalThis.fetch = jest.fn(async (input: string) => {
      if (input.endsWith('/api/v1/attendance/me/summary')) {
        return jsonResponse(200, {
          overallPercentage: 78,
          totalAttended: 7,
          totalConducted: 9,
          thresholdPercent: 80,
          subjects: [
            {
              courseCode: 'CS101',
              courseTitle: 'Algorithms',
              attendedClasses: 7,
              totalClasses: 9,
              percentage: 78,
            },
          ],
        });
      }
      return jsonResponse(404, {});
    }) as unknown as typeof fetch;

    const tree = await renderWithProviders(<StudentAttendanceScreen />);
    await waitFor(() => {
      expect(tree.getByTestId('student-attendance-content')).toBeTruthy();
    });
    expect(tree.getByText('MIN THRESHOLD · 80%')).toBeTruthy();
    expect(tree.getByText('Overall attendance is below 80%')).toBeTruthy();
    expect(tree.getByText('7 / 9 classes attended')).toBeTruthy();
  });

  it('loads faculty today sessions + roster and submits atomically when server confirms', async () => {
    let submittedBody: unknown = null;
    globalThis.fetch = jest.fn(async (input: string, init?: RequestInit) => {
      if (input.endsWith('/api/v1/attendance/today-sessions')) {
        return jsonResponse(200, {
          date: '2026-12-03',
          dayOrder: 1,
          sessions: [
            {
              slotId: 'slot-1',
              date: '2026-12-03',
              courseCode: 'CS101',
              courseTitle: 'Algorithms',
              periodLabel: 'Period 1 · CS-DEMO-A',
              isSubmitted: false,
              isEditable: true,
              editableUntilIso: '2026-12-04T09:00:00.000Z',
            },
          ],
        });
      }
      if (input.includes('/api/v1/attendance/slots/slot-1/roster?date=2026-12-03')) {
        return jsonResponse(200, {
          editableUntilIso: '2026-12-04T09:00:00.000Z',
          rows: [
            { studentId: 'stu-1', rollNumber: 'DEMO2601', fullName: 'Sam', status: 'present' },
          ],
        });
      }
      if (input.endsWith('/api/v1/attendance/slots/slot-1/submit') && init?.method === 'POST') {
        submittedBody = JSON.parse(String(init.body));
        return jsonResponse(200, { sessionId: 'sess-99', action: 'ATTENDANCE_MARKED' });
      }
      return jsonResponse(404, {});
    }) as unknown as typeof fetch;

    const tree = await renderWithProviders(<FacultyAttendanceScreen />);
    await waitFor(() => {
      expect(tree.getByTestId('faculty-attendance-content')).toBeTruthy();
    });

    await fireEvent.press(tree.getByLabelText('Absent'));
    await fireEvent.press(tree.getByTestId('submit-attendance-btn'));

    await waitFor(() => {
      expect(tree.getByTestId('attendance-submit-success')).toBeTruthy();
    });
    expect(submittedBody).toEqual({
      date: '2026-12-03',
      records: [{ studentId: 'stu-1', status: 'absent' }],
    });
    expect(tree.queryByTestId('attendance-submit-error')).toBeNull();
  });

  it('never shows success and preserves draft marks when submit fails on server', async () => {
    globalThis.fetch = jest.fn(async (input: string) => {
      if (input.endsWith('/api/v1/attendance/today-sessions')) {
        return jsonResponse(200, {
          date: '2026-12-03',
          dayOrder: 1,
          sessions: [
            {
              slotId: 'slot-1',
              date: '2026-12-03',
              courseCode: 'CS101',
              courseTitle: 'Algorithms',
              periodLabel: 'Period 1 · CS-DEMO-A',
              isSubmitted: true,
              isEditable: false,
              editableUntilIso: '2026-12-01T09:00:00.000Z',
            },
          ],
        });
      }
      if (input.includes('/api/v1/attendance/slots/slot-1/roster?date=2026-12-03')) {
        return jsonResponse(200, {
          editableUntilIso: '2026-12-01T09:00:00.000Z',
          rows: [
            { studentId: 'stu-1', rollNumber: 'DEMO2601', fullName: 'Sam', status: 'present' },
          ],
        });
      }
      return jsonResponse(403, {
        error: { code: 'FORBIDDEN', message: 'The 24-hour edit window has expired' },
      });
    }) as unknown as typeof fetch;

    const tree = await renderWithProviders(
      <FacultyAttendanceScreen attendanceRepository={defaultAttendanceRepository} />
    );
    await waitFor(() => {
      expect(tree.getByTestId('faculty-attendance-content')).toBeTruthy();
    });

    await fireEvent.press(tree.getByLabelText('Late'));
    await fireEvent.press(tree.getByTestId('submit-attendance-btn'));

    await waitFor(() => {
      expect(tree.getByTestId('attendance-submit-error')).toBeTruthy();
    });
    expect(tree.queryByTestId('attendance-submit-success')).toBeNull();
    expect(tree.getAllByText('The 24-hour edit window has expired').length).toBeGreaterThanOrEqual(
      1
    );
    expect(tree.getByTestId('attendance-unsaved-badge')).toBeTruthy();
  });
});
