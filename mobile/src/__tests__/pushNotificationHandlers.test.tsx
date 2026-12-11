import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { RootNavigator } from '../navigation/RootNavigator';
import type { AuthSession } from '../repositories/types';
import * as pushService from '../services/pushNotifications';
import { useFcmRegistrationLifecycle } from '../services/usePushNotificationsLifecycle';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

const STUDENT_SESSION: AuthSession = {
  accessToken: 'acc-live-1',
  user: {
    id: 'u-stu-1',
    fullName: 'Ananya Rao',
    email: 'ananya@campus.edu',
    role: 'student',
    department: 'MCA',
    mustRotatePassword: false,
  },
};

function makeNotificationResponse(
  id: string,
  data: Record<string, unknown>
): Notifications.NotificationResponse {
  return {
    actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER ?? 'expo.modules.notifications.actions.DEFAULT',
    notification: {
      date: Date.now(),
      request: {
        identifier: id,
        content: {
          title: 'Campus Alert',
          subtitle: null,
          body: 'Tap to view',
          data,
          sound: null,
          badge: null,
        },
        trigger: null,
      },
    },
  } as unknown as Notifications.NotificationResponse;
}

describe('Mobile FCM Registration Lifecycle & Notification Tap Navigation', () => {
  const prevApiUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://hello-campus.onrender.com';
    useUiStore.setState({ isOnboardingDismissed: true, devSampleDataEnabled: false });
    useSessionStore.setState({ session: null, isDevPreview: false });
    jest.spyOn(pushService, 'isRunningInExpoGoEnvironment').mockReturnValue(false);
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        assignments: [],
        announcements: [],
        notifications: [],
        records: [],
        periods: [],
        breaks: [],
        slots: [],
        unreadCount: 0,
        nextCursor: null,
      }),
    })) as unknown as typeof fetch;
  });

  afterAll(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = prevApiUrl;
    globalThis.fetch = originalFetch;
  });

  it('registers token after login, handles token rotation, and invalidates queries on foreground push', async () => {
    const regSpy = jest
      .spyOn(pushService, 'registerPushDeviceForSession')
      .mockResolvedValue({ status: 'registered' });
    const refreshSpy = jest
      .spyOn(pushService, 'refreshPushDeviceTokenForSession')
      .mockResolvedValue({ status: 'registered' });

    let tokenCallback: ((tok: Notifications.DevicePushToken) => void) | undefined;
    let receivedCallback: ((n: Notifications.Notification) => void) | undefined;
    (Notifications.addPushTokenListener as jest.Mock).mockImplementation((cb) => {
      tokenCallback = cb;
      return { remove: jest.fn() };
    });
    (Notifications.addNotificationReceivedListener as jest.Mock).mockImplementation((cb) => {
      receivedCallback = cb;
      return { remove: jest.fn() };
    });

    const queryClient = new QueryClient();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

    function Harness() {
      useFcmRegistrationLifecycle(queryClient);
      return null;
    }

    await render(
      <QueryClientProvider client={queryClient}>
        <Harness />
      </QueryClientProvider>
    );
    expect(regSpy).not.toHaveBeenCalled();

    // Pending password rotation -> must NOT register yet
    await act(async () => {
      useSessionStore.getState().setSession({
        ...STUDENT_SESSION,
        user: { ...STUDENT_SESSION.user, mustRotatePassword: true },
      });
    });
    expect(regSpy).not.toHaveBeenCalled();

    // Completed password rotation -> registers and subscribes to token rotation & foreground arrival
    await act(async () => {
      useSessionStore.getState().setSession(STUDENT_SESSION);
    });
    expect(regSpy).toHaveBeenCalledWith(STUDENT_SESSION, false);
    expect(tokenCallback).toBeDefined();
    expect(receivedCallback).toBeDefined();

    await act(async () => {
      tokenCallback?.({ type: 'android', data: 'rotated-tok-77777' });
      receivedCallback?.({} as Notifications.Notification);
    });
    expect(refreshSpy).toHaveBeenCalledWith(STUDENT_SESSION, false, 'rotated-tok-77777');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['notifications'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['announcements'] });
  });

  it('defers cold-start terminated notification navigation until authenticated, then routes to target screen', async () => {
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValueOnce(
      makeNotificationResponse('notif-cold-1', {
        targetKind: 'assignment',
        targetId: '11111111-1111-4111-8111-111111111111',
      })
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const tree = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider initialMode="light">
            <ToastProvider>
              <RootNavigator />
            </ToastProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    );

    // Unauthenticated -> stays on Login screen, does NOT open Assignments
    await waitFor(() => expect(tree.getByTestId('login-screen')).toBeTruthy());
    expect(tree.queryByTestId('student-assignments-screen')).toBeNull();

    // Authenticate -> cold-start notification tap routes straight to AssignmentsTab
    await act(async () => {
      useSessionStore.getState().setSession(STUDENT_SESSION);
    });
    await waitFor(() => expect(tree.getByTestId('student-assignments-screen')).toBeTruthy());
  });

  it('handles background tap responses while authenticated and ignores malformed payloads', async () => {
    let responseCallback: ((res: Notifications.NotificationResponse) => void) | undefined;
    (Notifications.addNotificationResponseReceivedListener as jest.Mock).mockImplementation(
      (cb) => {
        responseCallback = cb;
        return { remove: jest.fn() };
      }
    );

    useSessionStore.setState({ session: STUDENT_SESSION, isDevPreview: false });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const tree = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider initialMode="light">
            <ToastProvider>
              <RootNavigator />
            </ToastProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    );

    await waitFor(() => expect(tree.getByTestId('student-home-screen')).toBeTruthy());

    // Malformed payload is safely ignored
    await act(async () => {
      responseCallback?.(makeNotificationResponse('bad-1', { targetKind: 'invalid_route' }));
    });
    expect(tree.getByTestId('student-home-screen')).toBeTruthy();

    // Valid announcement payload navigates to AnnouncementsScreen
    await act(async () => {
      responseCallback?.(
        makeNotificationResponse('ann-1', {
          targetKind: 'announcement',
          targetId: '22222222-2222-4222-8222-222222222222',
        })
      );
    });
    await waitFor(() => expect(tree.getByTestId('announcements-screen')).toBeTruthy());
  });
});
