import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { TimetableDayView } from '../features/timetable/TimetableDayView';
import type { FacultyHomeRepositories } from '../repositories/campusRepositories';
import type { AttendanceRepository, FacultyRepository } from '../repositories/types';
import { FacultyAttendanceScreen } from '../screens/faculty/FacultyAttendanceScreen';
import { FacultyHomeScreen } from '../screens/faculty/FacultyHomeScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false, gcTime: 0 } },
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

describe('Mobile Substitutions Display (Faculty Home, Attendance, Student Timetable)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('shows Substitute and Substituted tags on Faculty Home', async () => {
    const repos: FacultyHomeRepositories = {
      faculty: {
        getTodaySchedule: jest.fn(async () => ({
          dayOrder: 1,
          dateIso: '2026-12-13',
          classes: [
            { id: 'slot-1', classCode: 'CS-A', dayOrder: 1, periodNumber: 1, startTime: '09:00', endTime: '09:50', courseTitle: 'Algorithms', room: 'R101', substitute: true },
            { id: 'slot-2', classCode: 'CS-B', dayOrder: 1, periodNumber: 2, startTime: '09:50', endTime: '10:40', courseTitle: 'DBMS', room: 'R102', substituted: true },
          ],
        })),
        getPendingReviews: jest.fn(async () => []),
      },
      announcements: { listAnnouncements: jest.fn(async () => []), markAsRead: jest.fn() },
      attendance: {
        getTodaySessions: jest.fn(async () => [
          { sessionId: 'slot-1::2026-12-13', slotId: 'slot-1', courseCode: 'CS-A', courseTitle: 'Algorithms', periodLabel: 'Period 1 · CS-A', isSubmitted: false, isEditable: true, substitute: true },
          { sessionId: 'slot-2::2026-12-13', slotId: 'slot-2', courseCode: 'CS-B', courseTitle: 'DBMS', periodLabel: 'Period 2 · CS-B', isSubmitted: false, isEditable: false, substituted: true },
        ]),
        getLowAttendanceStudents: jest.fn(async () => []),
      },
    };

    const tree = await renderWithProviders(<FacultyHomeScreen repositories={repos} />);
    await waitFor(() => expect(tree.getAllByText('Substitute').length).toBeGreaterThanOrEqual(1));
    expect(tree.getAllByText('Substituted').length).toBeGreaterThanOrEqual(1);
  });

  it('shows Substituted read-only banner and Substitute pill on Faculty Attendance', async () => {
    const attendanceRepo: AttendanceRepository = {
      getStudentOverview: jest.fn(),
      getTodaySessions: jest.fn(async () => [
        { sessionId: 'slot-2::2026-12-13', slotId: 'slot-2', courseCode: 'CS-B', courseTitle: 'DBMS', periodLabel: 'Period 2 · CS-B', isSubmitted: false, isEditable: false, substituted: true, substituteFacultyName: 'Dr. Meera Sen' },
        { sessionId: 'slot-1::2026-12-13', slotId: 'slot-1', courseCode: 'CS-A', courseTitle: 'Algorithms', periodLabel: 'Period 1 · CS-A', isSubmitted: false, isEditable: true, substitute: true },
      ]),
      getSessionRoster: jest.fn(async () => ({
        sessionId: 'slot-2::2026-12-13',
        editableUntilIso: '2026-12-14T10:00:00Z',
        isSubmitted: false,
        isEditable: false,
        substituted: true,
        substituteFacultyName: 'Dr. Meera Sen',
        rows: [{ studentId: 's1', rollNumber: '01', fullName: 'Student One', status: 'present' as const }],
      })),
      submitSessionAttendance: jest.fn(),
    };
    const facultyRepo: FacultyRepository = {
      getTodaySchedule: jest.fn(),
      getPendingReviews: jest.fn(async () => []),
    };

    const tree = await renderWithProviders(
      <FacultyAttendanceScreen attendanceRepository={attendanceRepo} facultyRepository={facultyRepo} />
    );

    await waitFor(() => expect(tree.getByTestId('attendance-substituted-banner')).toBeTruthy());
    expect(tree.getByText(/Covered by Dr\. Meera Sen/i)).toBeTruthy();
    expect(tree.getByText('Substitute')).toBeTruthy();
    expect(tree.queryByTestId('submit-attendance-btn')).toBeNull();
  });

  it('renders substitute name and tag on Student TimetableDayView without altering base slots', async () => {
    const tree = await renderWithProviders(
      <TimetableDayView
        dayOrder={1}
        todayDayOrder={1}
        activePeriodNumber={1}
        slots={[
          {
            id: 'slot-1',
            dayOrder: 1,
            periodNumber: 1,
            startTime: '09:00',
            endTime: '09:50',
            courseTitle: 'Algorithms',
            room: 'R101',
            instructorName: 'Dr. Meera Sen',
            facultyInitials: ['MS'],
            slotType: 'theory',
            substitute: true,
            substituteFacultyName: 'Dr. Meera Sen',
          },
        ]}
      />
    );

    expect(tree.getByText('Substitute')).toBeTruthy();
    expect(tree.getByText('Substitute: Dr. Meera Sen')).toBeTruthy();
  });
});
