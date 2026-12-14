import { type NavigationContainerRefWithCurrent } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import * as fileTransfer from '../api/fileTransfer';
import {
  computeEventLiveStatus,
  filterMobileEvents,
  formatEventScheduleSummary,
  isEventOnIstDate,
  sortEventsForHomeDashboard,
} from '../features/events/eventHelpers';
import type { AppStackParamList } from '../navigation/types';
import type { EventItemModel, EventRepository } from '../repositories/types';
import { EventDetailsScreen } from '../screens/shared/EventDetailsScreen';
import { EventsScreen } from '../screens/shared/EventsScreen';
import { FacultyHomeScreen } from '../screens/faculty/FacultyHomeScreen';
import { StudentHomeScreen } from '../screens/student/StudentHomeScreen';
import { parsePushNotificationPayload } from '../services/pushNotifications';
import { navigateFromPushPayload } from '../services/usePushNotificationsLifecycle';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type AccentColorId, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
  };
});

function makeEvent(overrides: Partial<EventItemModel> = {}): EventItemModel {
  return {
    id: 'evt-1',
    title: 'Cloud & AI Summit',
    description: 'Keynotes and hands-on workshops across campus labs.',
    category: 'workshop',
    venue: 'Main Auditorium',
    organizingDepartmentId: 'dept-cs',
    organizingDepartmentName: 'Computer Science',
    startsAtIso: '2026-12-20T04:30:00.000Z', // 10:00 AM IST
    endsAtIso: '2026-12-20T06:30:00.000Z', // 12:00 PM IST
    isAllDay: false,
    isMultiDay: false,
    registrationUrl: 'https://campus.edu/ai-summit',
    workflowStatus: 'published',
    liveStatus: 'UPCOMING',
    statusReason: null,
    visibility: 'college',
    targetDepartmentId: null,
    targetDepartmentName: null,
    targetClassIds: [],
    poster: {
      fileId: 'file-poster-1',
      url: '/api/v1/files/file-poster-1/download',
      mimeType: 'image/png',
      fileName: 'poster.png',
      sizeBytes: 1024,
    },
    attachments: [
      {
        id: 'att-1',
        fileId: 'file-att-1',
        downloadUrl: '/api/v1/files/file-att-1/download',
        mimeType: 'application/pdf',
        fileName: 'schedule.pdf',
        sizeBytes: 2048,
        sizeLabel: '2 KB',
      },
    ],
    createdByUserId: 'u-admin',
    createdByName: 'Campus Admin',
    publishedAtIso: '2026-12-14T06:00:00.000Z',
    reviewedAtIso: null,
    version: 1,
    createdAtIso: '2026-12-14T05:00:00.000Z',
    updatedAtIso: '2026-12-14T06:00:00.000Z',
    ...overrides,
  };
}

function renderWithProviders(
  node: React.ReactElement,
  options: { mode?: ThemeMode; accent?: AccentColorId } = {}
) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  return render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <QueryClientProvider client={client}>
        <ThemeProvider initialMode={options.mode ?? 'light'} initialAccentId={options.accent ?? 'lime'}>
          <ToastProvider>{node}</ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase 2F-3 Campus Events Mobile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
    useSessionStore.setState({
      session: {
        accessToken: 'acc-tok',
        user: {
          id: 'u-stu-1',
          fullName: 'Ananya Rao',
          email: 'ananya@campus.edu',
          role: 'student',
          department: 'CSE',
        },
      },
      isDevPreview: false,
    });
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('computes Asia/Kolkata IST status transitions, midnight boundaries, all-day & multi-day schedules cleanly', () => {
    const ev = makeEvent({
      startsAtIso: '2026-12-20T04:30:00.000Z', // 10:00 AM IST
      endsAtIso: '2026-12-20T06:30:00.000Z', // 12:00 PM IST
    });
    expect(computeEventLiveStatus(ev, new Date('2026-12-20T04:29:59.000Z'))).toBe('UPCOMING');
    expect(computeEventLiveStatus(ev, new Date('2026-12-20T04:30:00.000Z'))).toBe('HAPPENING_NOW');
    expect(computeEventLiveStatus(ev, new Date('2026-12-20T06:30:00.000Z'))).toBe('COMPLETED');
    expect(
      computeEventLiveStatus({ ...ev, workflowStatus: 'cancelled' }, new Date('2026-12-20T05:00:00.000Z'))
    ).toBe('CANCELLED');
    expect(
      computeEventLiveStatus({ ...ev, workflowStatus: 'postponed' }, new Date('2026-12-20T05:00:00.000Z'))
    ).toBe('POSTPONED');

    // Half-open all-day Dec 20 IST [2026-12-19T18:30Z, 2026-12-20T18:30Z) must NOT spill into Dec 21 IST
    const allDay = makeEvent({
      startsAtIso: '2026-12-19T18:30:00.000Z',
      endsAtIso: '2026-12-20T18:30:00.000Z',
      isAllDay: true,
    });
    expect(isEventOnIstDate(allDay, '2026-12-20')).toBe(true);
    expect(isEventOnIstDate(allDay, '2026-12-21')).toBe(false);
    expect(formatEventScheduleSummary(allDay)).toContain('All Day (IST)');

    const multiDay = makeEvent({
      startsAtIso: '2026-12-20T18:30:00.000Z', // Dec 21 IST
      endsAtIso: '2026-12-22T18:30:00.000Z', // Dec 23 IST exclusive
      isAllDay: true,
      isMultiDay: true,
    });
    expect(isEventOnIstDate(multiDay, '2026-12-21')).toBe(true);
    expect(isEventOnIstDate(multiDay, '2026-12-22')).toBe(true);
    expect(isEventOnIstDate(multiDay, '2026-12-23')).toBe(false);
    expect(formatEventScheduleSummary(multiDay)).toBe('Dec 21 – Dec 22 · All Day (IST)');

    // Home dashboard prioritizes HAPPENING_NOW before UPCOMING
    const sorted = sortEventsForHomeDashboard(
      [
        makeEvent({ id: 'e-up', startsAtIso: '2026-12-20T07:00:00.000Z', endsAtIso: '2026-12-20T08:00:00.000Z' }),
        makeEvent({ id: 'e-live', startsAtIso: '2026-12-20T04:00:00.000Z', endsAtIso: '2026-12-20T06:00:00.000Z' }),
      ],
      new Date('2026-12-20T05:00:00.000Z')
    );
    expect(sorted.map((s) => s.id)).toEqual(['e-live', 'e-up']);

    expect(
      filterMobileEvents([ev], {
        tab: 'upcoming',
        search: 'auditorium',
        category: 'workshop',
        now: new Date('2026-12-20T04:00:00.000Z'),
      })
    ).toHaveLength(1);
  });

  it('renders Today\'s Events on Student Home & Faculty Home prioritizing HAPPENING_NOW and handles empty/error states', async () => {
    const liveNow = new Date(Date.now() - 15 * 60_000).toISOString();
    const liveEnd = new Date(Date.now() + 45 * 60_000).toISOString();
    const upcomingStart = new Date(Date.now() + 2 * 60 * 60_000).toISOString();
    const upcomingEnd = new Date(Date.now() + 3 * 60 * 60_000).toISOString();

    const todayList = [
      makeEvent({ id: 'e-upcoming', title: 'Evening Music Club', startsAtIso: upcomingStart, endsAtIso: upcomingEnd }),
      makeEvent({ id: 'e-now', title: 'Live Coding Sprint', startsAtIso: liveNow, endsAtIso: liveEnd }),
    ];

    const stuTree = await renderWithProviders(
      <StudentHomeScreen
        repositories={{
          timetable: {
            getTodayDayOrder: jest.fn(async () => ({ dayOrder: 2, dateIso: '2026-12-20' })),
            getSlotsForDayOrder: jest.fn(async () => []),
          },
          attendance: {
            getStudentOverview: jest.fn(async () => ({
              overallPercentage: 88,
              totalAttended: 22,
              totalConducted: 25,
              subjects: [],
            })),
            getSessionRoster: jest.fn(),
            submitSessionAttendance: jest.fn(),
          },
          assignments: { listAssignments: jest.fn(async () => []) },
          announcements: { listAnnouncements: jest.fn(async () => []), markAsRead: jest.fn() },
          events: {
            listEvents: jest.fn(async () => todayList),
            getTodayEvents: jest.fn(async () => todayList),
            getEventById: jest.fn(async () => todayList[0]!),
          },
        }}
      />
    );

    await waitFor(() =>
      expect(stuTree.getByTestId('student-today-events-card-e-now')).toBeTruthy()
    );
    expect(stuTree.getByText('HAPPENING NOW')).toBeTruthy();
    expect(stuTree.getByTestId('student-today-events-card-e-upcoming')).toBeTruthy();

    await fireEvent.press(stuTree.getByTestId('student-today-events-card-e-now'));
    expect(mockNavigate).toHaveBeenCalledWith('EventDetails', {
      eventId: 'e-now',
      initialEvent: todayList[1],
    });
    await stuTree.unmount();

    // Faculty Home handles events failure gracefully inside Today's Events without breaking dashboard
    const facTree = await renderWithProviders(
      <FacultyHomeScreen
        repositories={{
          faculty: {
            getTodaySchedule: jest.fn(async () => ({
              dayOrder: 2,
              dateIso: '2026-12-20',
              classes: [],
            })),
            getPendingReviews: jest.fn(async () => []),
          },
          attendance: {
            getTodaySessions: jest.fn(async () => []),
            getLowAttendanceStudents: jest.fn(async () => []),
          },
          announcements: { listAnnouncements: jest.fn(async () => []), markAsRead: jest.fn() },
          events: {
            listEvents: jest.fn(async () => []),
            getTodayEvents: jest.fn().mockRejectedValue(new Error('Events API unreachable')),
            getEventById: jest.fn(),
          },
        }}
      />
    );

    await waitFor(() =>
      expect(facTree.getByTestId('faculty-today-events-error')).toBeTruthy()
    );
    await facTree.unmount();
  });

  it('transitions EventsScreen statuses automatically with fake timers, foreground refresh, filters, faculty submit & offline/theme', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    jest.setSystemTime(new Date('2026-12-20T04:29:40.000Z')); // 9:59:40 AM IST

    let listCallCount = 0;
    const targetEvent = makeEvent({
      id: 'evt-live-tick',
      title: 'IST Live Transition Event',
      startsAtIso: '2026-12-20T04:30:00.000Z', // 10:00 AM IST
      endsAtIso: '2026-12-20T05:30:00.000Z',
    });

    const createEventRequest = jest.fn(async () =>
      makeEvent({
        id: 'evt-fac-req',
        title: 'Faculty Robotics Fair',
        workflowStatus: 'pending_approval',
        liveStatus: 'PENDING_APPROVAL',
      })
    );

    const repo: EventRepository = {
      listEvents: jest.fn(async () => {
        listCallCount += 1;
        return [targetEvent];
      }),
      getTodayEvents: jest.fn(async () => [targetEvent]),
      getEventById: jest.fn(async () => targetEvent),
      createEventRequest,
      listClassOptions: jest.fn(async () => [{ label: 'CS-A · CSE', value: 'cls-1' }]),
    };

    const appStateListeners: ((next: AppStateStatus) => void)[] = [];
    const addListenerSpy = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_evt, fn) => {
        appStateListeners.push(fn);
        return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
      });

    useSessionStore.setState({
      session: {
        accessToken: 'fac-tok',
        user: {
          id: 'u-fac-1',
          fullName: 'Dr. Iyer',
          email: 'iyer@campus.edu',
          role: 'faculty',
          department: 'CSE',
        },
      },
      isDevPreview: false,
    });

    const tree = await renderWithProviders(<EventsScreen repository={repo} isOffline />, {
      mode: 'dark',
      accent: 'purple',
    });

    try {
      await waitFor(() => expect(tree.getByTestId('event-card-evt-live-tick')).toBeTruthy());
      expect(tree.getByTestId('events-offline-banner')).toBeTruthy();
      expect(tree.getByText('UPCOMING')).toBeTruthy();

      // Advance 25s across 10:00:00 AM IST boundary -> auto-transitions without extra API call
      const callsBeforeTick = listCallCount;
      await act(async () => {
        await jest.advanceTimersByTimeAsync(25_000);
      });
      await waitFor(() => expect(tree.getByText('HAPPENING NOW')).toBeTruthy());
      expect(listCallCount).toBe(callsBeforeTick);

      // Foreground return refreshes queries
      await act(async () => {
        appStateListeners.forEach((fn) => fn('background'));
        appStateListeners.forEach((fn) => fn('active'));
      });
      await waitFor(() => expect(listCallCount).toBeGreaterThan(callsBeforeTick));

      // Faculty submits an event request (never self-approved)
      await fireEvent.press(tree.getByTestId('events-submit-request-btn'));
      expect(tree.getByTestId('faculty-event-request-modal')).toBeTruthy();

      await fireEvent.press(tree.getByTestId('faculty-event-submit-btn'));
      expect(tree.getByTestId('faculty-event-form-error')).toBeTruthy();

      await fireEvent.changeText(
        tree.getByTestId('faculty-event-title'),
        'Faculty Robotics Fair'
      );
      await fireEvent.changeText(tree.getByTestId('faculty-event-venue'), 'Robotics Lab');
      await fireEvent.changeText(
        tree.getByTestId('faculty-event-description'),
        'Demo session for students'
      );
      await fireEvent.press(tree.getByTestId('faculty-event-submit-btn'));

      await waitFor(() => expect(createEventRequest).toHaveBeenCalledTimes(1));
    } finally {
      addListenerSpy.mockRestore();
      await tree.unmount();
    }
  });

  it('supports EventDetailsScreen downloads, 403/404 handling, and EVENT notification deep linking', async () => {
    const dlSpy = jest
      .spyOn(fileTransfer, 'downloadAndOpenAuthorizedFile')
      .mockResolvedValue({ openedUrl: 'file:///tmp/schedule.pdf', message: 'Downloaded' });

    const cancelledEv = makeEvent({
      id: 'evt-det-1',
      workflowStatus: 'cancelled',
      liveStatus: 'CANCELLED',
      statusReason: 'Auditorium maintenance',
    });

    const detailTree = await renderWithProviders(
      <EventDetailsScreen
        route={{ params: { eventId: cancelledEv.id } }}
        repository={{
          listEvents: jest.fn(async () => [cancelledEv]),
          getTodayEvents: jest.fn(async () => []),
          getEventById: jest.fn(async () => cancelledEv),
        }}
      />
    );

    await waitFor(() => expect(detailTree.getByTestId('event-details-title')).toBeTruthy());
    expect(detailTree.getByTestId('event-details-status-reason')).toHaveTextContent(
      /Auditorium maintenance/
    );
    expect(detailTree.getByTestId('event-details-poster')).toBeTruthy();

    await fireEvent.press(detailTree.getByTestId('announcement-attachment-item-0'));
    await waitFor(() =>
      expect(dlSpy).toHaveBeenCalledWith(
        '/api/v1/files/file-att-1/download',
        'schedule.pdf',
        'schedule.pdf'
      )
    );
    await detailTree.unmount();

    // Deleted/unauthorized event returns clean ErrorState without crash
    const errTree = await renderWithProviders(
      <EventDetailsScreen
        route={{ params: { eventId: 'evt-missing' } }}
        repository={{
          listEvents: jest.fn(async () => []),
          getTodayEvents: jest.fn(async () => []),
          getEventById: jest.fn().mockRejectedValue(new Error('You are not authorized for this event')),
        }}
      />
    );
    await waitFor(() => expect(errTree.getByTestId('event-details-error')).toBeTruthy());
    await errTree.unmount();

    // Push notification deep linking supports EVENT targetKind
    const parsed = parsePushNotificationPayload({
      targetKind: 'EVENT',
      targetId: '11111111-1111-4111-8111-111111111111',
    });
    expect(parsed).toEqual({
      targetKind: 'event',
      targetId: '11111111-1111-4111-8111-111111111111',
    });

    const fakeNav = {
      isReady: () => true,
      navigate: jest.fn(),
    } as unknown as NavigationContainerRefWithCurrent<AppStackParamList>;
    navigateFromPushPayload(fakeNav, parsed!, 'student');
    expect(fakeNav.navigate).toHaveBeenCalledWith('EventDetails', {
      eventId: '11111111-1111-4111-8111-111111111111',
    });
    dlSpy.mockRestore();
  });
});
