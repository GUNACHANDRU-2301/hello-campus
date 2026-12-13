import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { CAMPUS_RULES } from '../config/campusRules';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type { FacultyHomeRepositories } from '../repositories/campusRepositories';
import { FacultyHomeScreen } from '../screens/faculty/FacultyHomeScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return { ...actual, useNavigation: () => ({ navigate: mockNavigate }) };
});

function renderFacultyHome(
  props: { repositories?: FacultyHomeRepositories; isOffline?: boolean } = {},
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
              <FacultyHomeScreen {...props} />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 4: FacultyHomeScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
    useSessionStore.setState({
      session: {
        accessToken: 'tok',
        user: {
          id: 'f1',
          fullName: 'Dr. Arvind Iyer',
          email: 'arvind@hellocampus.edu',
          role: 'faculty',
          department: 'CSE',
        },
      },
      isDevPreview: false,
    });
  });

  it('shows skeleton while loading, then Server not connected error state with retry', async () => {
    let rejectSchedule!: (err: Error) => void;
    const getTodaySchedule = jest.fn(
      () =>
        new Promise<{ dayOrder: number; dateIso: string; classes: readonly [] }>((_, reject) => {
          rejectSchedule = reject;
        })
    );
    const pendingRepos: FacultyHomeRepositories = {
      faculty: { getTodaySchedule, getPendingReviews: jest.fn(async () => []) },
      attendance: {
        getTodaySessions: jest.fn(async () => []),
        getLowAttendanceStudents: jest.fn(async () => []),
      },
      announcements: { listAnnouncements: jest.fn(async () => []), markAsRead: jest.fn() },
    };

    const tree = await renderFacultyHome({ repositories: pendingRepos });
    expect(tree.getByTestId('faculty-home-skeleton')).toBeTruthy();

    await act(async () => {
      rejectSchedule(new BackendNotConnectedError());
    });
    await waitFor(() => {
      expect(tree.getByTestId('faculty-home-error')).toBeTruthy();
    });
    expect(tree.getByText('Could not load faculty home')).toBeTruthy();
    expect(tree.queryByTestId('sample-data-badge')).toBeNull();

    await fireEvent.press(tree.getByText('Try again'));
    expect(getTodaySchedule).toHaveBeenCalledTimes(2);
    await act(async () => {
      rejectSchedule(new BackendNotConnectedError());
    });
  });

  it('shows error state with default unconnected repositories and never fakes data', async () => {
    const tree = await renderFacultyHome();
    await waitFor(() => {
      expect(tree.getByTestId('faculty-home-error')).toBeTruthy();
    });
    expect(tree.queryByTestId('sample-data-badge')).toBeNull();
    expect(tree.queryByTestId('faculty-home-content')).toBeNull();
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'renders classes, Mark attendance CTA, pending reviews, and announcements in %s mode',
    async (mode) => {
      const classesOverLimit = Array.from({ length: CAMPUS_RULES.periodsPerDay + 2 }, (_, i) => ({
        id: `fc-${i + 1}`,
        dayOrder: 2,
        periodNumber: i + 1,
        startTime: `0${i + 8}:30`,
        endTime: `0${i + 9}:20`,
        courseCode: `CS40${i + 1}`,
        courseTitle: `Faculty Course ${i + 1}`,
        room: `LH-${200 + i}`,
        batchOrSection: 'III CSE A',
      }));

      const getTodaySchedule = jest.fn(async () => ({
        dayOrder: 2,
        dateIso: '2026-12-01T09:00:00Z',
        classes: classesOverLimit,
      }));

      const repos: FacultyHomeRepositories = {
        faculty: {
          getTodaySchedule,
          getPendingReviews: jest.fn(async () => [
            {
              assignmentId: 'rev-1',
              classId: 'class-a',
              classCode: 'A1',
              title: 'Distributed Lab 2',
              pendingCount: 14,
              totalCount: 55,
              dueAtIso: '2026-12-03T17:00:00Z',
            },
          ]),
        },
        announcements: {
          listAnnouncements: jest.fn(async () => [
            {
              id: 'fa-1',
              title: 'Department Meeting',
              body: 'Room 104 at 4 PM',
              category: 'academic' as const,
              priority: 'high' as const,
              publishedAtIso: '2026-12-01T07:00:00Z',
              isUnread: true,
            },
          ]),
          markAsRead: jest.fn(),
        },
        attendance: {
          getTodaySessions: jest.fn(async () =>
            classesOverLimit.map((slot, index) => ({
              sessionId: `${slot.id}::2026-12-01`,
              slotId: slot.id,
              courseCode: slot.courseCode ?? slot.courseTitle,
              courseTitle: slot.courseTitle,
              periodLabel: `P${slot.periodNumber}`,
              isSubmitted: index === 0,
              isEditable: true,
            }))
          ),
          getLowAttendanceStudents: jest.fn(async () => []),
        },
      };

      const tree = await renderFacultyHome({ repositories: repos, isOffline: true }, mode);
      await waitFor(() => {
        expect(tree.getByTestId('faculty-home-content')).toBeTruthy();
      });

      expect(tree.getByText('Welcome, Dr. Arvind Iyer')).toBeTruthy();
      expect(tree.getByTestId('faculty-home-offline')).toBeTruthy();
      expect(tree.getByTestId(`faculty-day-pill-${CAMPUS_RULES.dayOrderCycleLength}`)).toBeTruthy();
      expect(tree.getByText('PENDING ATTENDANCE')).toBeTruthy();
      expect(tree.getByText('Distributed Lab 2')).toBeTruthy();
      expect(tree.getByText('Department Meeting')).toBeTruthy();
      expect(tree.queryByText(`P${CAMPUS_RULES.periodsPerDay + 1}`)).toBeNull();

      await fireEvent.press(tree.getByTestId('faculty-mark-attendance-cta'));
      expect(mockNavigate).toHaveBeenCalledWith('FacultyAttendanceTab', {
        initialSessionId: 'fc-2::2026-12-01',
      });

      await fireEvent.press(tree.getByText('New Assignment'));
      expect(mockNavigate).toHaveBeenCalledWith('FacultyAssignmentsTab', { initialMode: 'create' });
      await fireEvent.press(tree.getByText('Upload Material'));
      expect(mockNavigate).toHaveBeenCalledWith('Materials', { initialMode: 'upload' });
      await fireEvent.press(tree.getByText('Post Notice'));
      expect(mockNavigate).toHaveBeenCalledWith('Announcements', { initialSection: 'create' });

      const scroll = tree.getByTestId('faculty-home-scroll');
      await act(async () => {
        scroll.props.refreshControl.props.onRefresh();
      });
      await waitFor(() => {
        expect(getTodaySchedule).toHaveBeenCalledTimes(2);
        expect(scroll.props.refreshControl.props.refreshing).toBe(false);
      });
    }
  );

  it('renders EmptyState when faculty has no classes, reviews, or announcements', async () => {
    const emptyRepos: FacultyHomeRepositories = {
      faculty: {
        getTodaySchedule: jest.fn(async () => ({
          dayOrder: 1,
          dateIso: '2026-12-01T09:00:00Z',
          classes: [],
        })),
        getPendingReviews: jest.fn(async () => []),
      },
      attendance: {
        getTodaySessions: jest.fn(async () => []),
        getLowAttendanceStudents: jest.fn(async () => []),
      },
      announcements: { listAnnouncements: jest.fn(async () => []), markAsRead: jest.fn() },
    };

    const tree = await renderFacultyHome({ repositories: emptyRepos });
    await waitFor(() => {
      expect(tree.getByTestId('faculty-home-content')).toBeTruthy();
    });
    expect(tree.getByText('Reviews up to date')).toBeTruthy();
    expect(tree.getByText('Attendance on track')).toBeTruthy();
  });

});
