import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import * as tokenStorage from '../api/tokenStorage';
import { ToastProvider } from '../components';
import {
  defaultAnnouncementRepository,
  defaultStudentHomeRepositories,
} from '../repositories/campusRepositories';
import { AnnouncementsScreen } from '../screens/shared/AnnouncementsScreen';
import { StudentHomeScreen } from '../screens/student/StudentHomeScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return { ...actual, useNavigation: () => ({ navigate: mockNavigate }) };
});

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

async function renderWithProviders(ui: React.ReactElement) {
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

describe('Mobile B5b live Notifications Center, Bell Badge, and Target Navigation', () => {
  const prevApiUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(tokenStorage, 'getAccessToken').mockResolvedValue('tok-live');
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://192.168.1.50:4000';
    useUiStore.setState({ devSampleDataEnabled: false, isServerWakingUp: false });
    useSessionStore.setState({
      session: {
        accessToken: 'tok-live',
        user: {
          id: 'stu-1',
          fullName: 'Alex Student',
          email: 's@campus.edu',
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

  it('shows unread badge on StudentHomeScreen bell and opens notifications on tap', async () => {
    globalThis.fetch = jest.fn(async (input: string) => {
      if (input.endsWith('/api/v1/calendar/today')) {
        return jsonResponse(200, {
          calendarDay: { date: '2026-12-07', dayOrder: 1, isHoliday: false, holidayReason: null },
        });
      }
      if (input.includes('/api/v1/timetables/me')) {
        return jsonResponse(200, {
          mode: 'student',
          config: {
            dayOrderCycleLength: 6,
            periodsPerDay: 1,
            periods: [{ periodNumber: 1, startTime: '09:00', endTime: '09:50' }],
            breaks: [],
          },
          timetable: { status: 'PUBLISHED', slots: [] },
        });
      }
      if (input.endsWith('/api/v1/attendance/me/summary')) {
        return jsonResponse(200, {
          overallPercentage: 80,
          totalAttended: 8,
          totalConducted: 10,
          thresholdPercent: 75,
          subjects: [],
        });
      }
      if (input.endsWith('/api/v1/assignments')) return jsonResponse(200, { assignments: [] });
      if (input.endsWith('/api/v1/announcements')) return jsonResponse(200, { announcements: [] });
      if (input.includes('/api/v1/notifications')) {
        return jsonResponse(200, {
          unreadCount: 2,
          nextCursor: null,
          notifications: [
            {
              id: 'n-1',
              title: 'New notice',
              body: 'Hello',
              createdAtIso: new Date().toISOString(),
              isUnread: true,
              targetKind: 'announcement',
              targetId: 'ann-1',
            },
            {
              id: 'n-2',
              title: 'Attendance marked',
              body: 'Present',
              createdAtIso: new Date().toISOString(),
              isUnread: true,
              targetKind: 'attendance',
              targetId: 's-1',
            },
          ],
        });
      }
      return jsonResponse(404, {});
    }) as typeof fetch;

    const tree = await renderWithProviders(
      <StudentHomeScreen repositories={defaultStudentHomeRepositories} />
    );
    await waitFor(() => expect(tree.getByTestId('student-home-notifications-badge')).toBeTruthy());
    expect(tree.getByText('2')).toBeTruthy();

    await fireEvent.press(tree.getByTestId('student-home-notifications-btn'));
    expect(mockNavigate).toHaveBeenCalledWith('Announcements', { initialSection: 'notifications' });
  });

  it('calls live notifications APIs, keeps unread state on server error, and navigates to targetKind on tap', async () => {
    let failRead = true;
    let failAll = true;
    const nowIso = new Date().toISOString();
    globalThis.fetch = jest.fn(async (input: string, init?: RequestInit) => {
      if (input.endsWith('/api/v1/announcements')) {
        return jsonResponse(200, {
          announcements: [
            {
              id: 'ann-1',
              title: 'Exam Circular',
              body: 'Details',
              category: 'exam',
              priority: 'normal',
              audience: 'all',
              publishedAtIso: nowIso,
              isUnread: true,
              images: [],
            },
          ],
        });
      }
      if (input.endsWith('/api/v1/announcements/ann-1')) {
        return jsonResponse(200, {
          announcement: {
            id: 'ann-1',
            title: 'Exam Circular',
            body: 'Details',
            category: 'exam',
            priority: 'normal',
            audience: 'all',
            publishedAtIso: nowIso,
            isUnread: true,
            images: [],
          },
        });
      }
      if (input.includes('/api/v1/notifications?')) {
        return jsonResponse(200, {
          unreadCount: 2,
          nextCursor: null,
          notifications: [
            {
              id: 'n-asg',
              title: 'New CS401 assignment',
              body: 'Lab 1',
              createdAtIso: nowIso,
              isUnread: true,
              targetKind: 'assignment',
              targetId: 'asg-1',
            },
            {
              id: 'n-ann',
              title: 'Exam Circular',
              body: 'Details',
              createdAtIso: nowIso,
              isUnread: true,
              targetKind: 'announcement',
              targetId: 'ann-1',
            },
          ],
        });
      }
      if (input.endsWith('/api/v1/notifications/read-all') && init?.method === 'POST') {
        if (failAll)
          return jsonResponse(500, { error: { code: 'INTERNAL_ERROR', message: 'Failed' } });
        return jsonResponse(200, { updatedCount: 2 });
      }
      if (input.includes('/read') && init?.method === 'POST') {
        if (failRead) return jsonResponse(403, { error: { code: 'FORBIDDEN', message: 'Denied' } });
        return { ok: true, status: 204 } as unknown as Response;
      }
      return jsonResponse(404, {});
    }) as typeof fetch;

    const tree = await renderWithProviders(
      <AnnouncementsScreen
        repository={defaultAnnouncementRepository}
        route={{ params: { initialSection: 'notifications' } }}
      />
    );
    await waitFor(() => expect(tree.getByTestId('notification-item-n-asg')).toBeTruthy());
    expect(tree.getByText('2 UNREAD')).toBeTruthy();

    // Server failure never clears unread state
    await fireEvent.press(tree.getByTestId('notifications-mark-all-read-btn'));
    await waitFor(() => expect(tree.getByTestId('notifications-error-banner')).toBeTruthy());
    expect(tree.getByText('2 UNREAD')).toBeTruthy();

    // Tap assignment notification -> navigates to AssignmentsTab; retry mark-all succeeds
    failRead = false;
    await fireEvent.press(tree.getByTestId('notification-item-n-asg'));
    expect(mockNavigate).toHaveBeenCalledWith('MainTabs', { screen: 'AssignmentsTab' });

    failAll = false;
    await fireEvent.press(tree.getByTestId('notifications-mark-all-read-btn'));
    await waitFor(() => expect(tree.getByText('0 UNREAD')).toBeTruthy());

    // Tap announcement notification -> opens announcement detail
    await fireEvent.press(tree.getByTestId('notification-item-n-ann'));
    await waitFor(() => expect(tree.getByTestId('announcement-detail-view')).toBeTruthy());
  });
});
