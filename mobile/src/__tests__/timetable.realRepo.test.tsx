import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import {
  defaultAnnouncementRepository,
  defaultAssignmentRepository,
  defaultAttendanceRepository,
  defaultFacultyRepository,
  defaultTimetableRepository,
} from '../repositories/campusRepositories';
import { StudentHomeScreen } from '../screens/student/StudentHomeScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe('Mobile B6a live Timetable/Calendar repositories & Home partial backend', () => {
  const prevApiUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://192.168.1.50:4000';
    useUiStore.setState({ devSampleDataEnabled: false, isServerWakingUp: false });
    useSessionStore.setState({
      session: {
        accessToken: 'tok',
        user: {
          id: 's1',
          fullName: 'Sam Student',
          email: 's@campus.edu',
          role: 'student',
          department: 'CS',
        },
      },
      isDevPreview: false,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = prevApiUrl;
    globalThis.fetch = originalFetch;
  });

  it('fetches calendar Day Order and published student/faculty timetable slots', async () => {
    globalThis.fetch = jest.fn(async (input: string) => {
      if (input.endsWith('/api/v1/calendar/today')) {
        return jsonResponse(200, {
          calendarDay: { date: '2026-12-03', dayOrder: 2, isHoliday: false, holidayReason: null },
        });
      }
      return jsonResponse(200, {
        mode: 'student',
        config: {
          dayOrderCycleLength: 6,
          periodsPerDay: 2,
          periods: [
            { periodNumber: 1, startTime: '09:00', endTime: '09:50' },
            { periodNumber: 2, startTime: '09:50', endTime: '10:40' },
          ],
          breaks: [],
        },
        timetable: {
          status: 'PUBLISHED',
          slots: [
            {
              id: 'slot-1',
              dayOrder: 2,
              periodNumber: 1,
              periodSpan: 2,
              slotType: 'PRACTICAL',
              courseCode: 'CS102L',
              courseTitle: 'Systems Lab',
              room: 'Lab 2',
              batchOrSection: null,
              faculty: [{ facultyId: 'f1', initials: 'PN', fullName: 'Prof. Priya Nair' }],
            },
          ],
        },
      });
    }) as unknown as typeof fetch;

    const today = await defaultTimetableRepository.getTodayDayOrder();
    expect(today).toEqual({ dayOrder: 2, dateIso: '2026-12-03' });
    const slots = await defaultTimetableRepository.getSlotsForDayOrder(2);
    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({
      courseTitle: 'Systems Lab',
      periodSpan: 2,
      startTime: '09:00',
      endTime: '10:40',
      facultyInitials: ['PN'],
    });

    // Faculty mode mapping
    globalThis.fetch = jest.fn(async (input: string) => {
      if (input.endsWith('/api/v1/calendar/today')) {
        return jsonResponse(200, {
          calendarDay: { date: '2026-12-03', dayOrder: 1, isHoliday: false, holidayReason: null },
        });
      }
      return jsonResponse(200, {
        mode: 'faculty',
        config: null,
        facultySlots: [
          {
            slotId: 'fs-1',
            classId: 'c1',
            classCode: 'CS-A',
            className: 'CS A',
            departmentCode: 'CS',
            dayOrder: 1,
            periodNumber: 1,
            periodSpan: 1,
            startTime: '09:00',
            endTime: '09:50',
            slotType: 'THEORY',
            courseCode: 'CS101',
            courseTitle: 'Algorithms',
            room: '101',
            batchOrSection: null,
          },
        ],
      });
    }) as unknown as typeof fetch;

    const facSched = await defaultFacultyRepository.getTodaySchedule();
    expect(facSched.dayOrder).toBe(1);
    expect(facSched.classes[0]?.batchOrSection).toBe('CS-A');
  });

  it('renders StudentHomeScreen with live Day Order, Timetable, Attendance & Assignments while B5 remains unconnected', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    jest.setSystemTime(new Date('2026-12-03T09:15:00+05:30'));
    globalThis.fetch = jest.fn(async (input: string) => {
      if (input.endsWith('/api/v1/calendar/today')) {
        return jsonResponse(200, {
          calendarDay: { date: '2026-12-03', dayOrder: 1, isHoliday: false, holidayReason: null },
        });
      }
      if (input.endsWith('/api/v1/attendance/me/summary')) {
        return jsonResponse(200, {
          overallPercentage: 85,
          totalAttended: 17,
          totalConducted: 20,
          thresholdPercent: 75,
          subjects: [],
        });
      }
      if (input.endsWith('/api/v1/assignments')) {
        return jsonResponse(200, { assignments: [] });
      }
      if (input.endsWith('/api/v1/announcements')) {
        return jsonResponse(200, { announcements: [] });
      }
      if (input.includes('/api/v1/notifications')) {
        return jsonResponse(200, { notifications: [], unreadCount: 0, nextCursor: null });
      }
      return jsonResponse(200, {
        mode: 'student',
        config: {
          dayOrderCycleLength: 6,
          periodsPerDay: 1,
          periods: [{ periodNumber: 1, startTime: '09:00', endTime: '09:50' }],
          breaks: [],
        },
        timetable: {
          status: 'PUBLISHED',
          slots: [
            {
              id: 's1',
              dayOrder: 1,
              periodNumber: 1,
              periodSpan: 1,
              slotType: 'THEORY',
              courseCode: 'CS101',
              courseTitle: 'Algorithms',
              room: 'R1',
              batchOrSection: null,
              faculty: [],
            },
          ],
        },
      });
    }) as unknown as typeof fetch;

    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const tree = await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 16 },
        }}
      >
        <QueryClientProvider client={client}>
          <ThemeProvider initialMode="light">
            <ToastProvider>
              <NavigationContainer>
                <StudentHomeScreen
                  repositories={{
                    timetable: defaultTimetableRepository,
                    attendance: defaultAttendanceRepository,
                    assignments: defaultAssignmentRepository,
                    announcements: defaultAnnouncementRepository,
                  }}
                />
              </NavigationContainer>
            </ToastProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    );

    await waitFor(() => {
      expect(tree.getByTestId('student-home-content')).toBeTruthy();
    });
    expect(tree.getAllByText('Algorithms')).toHaveLength(2);
    expect(tree.queryByText('CS101')).toBeNull();
  });
});
