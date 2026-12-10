import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import React from 'react';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type {
  NotificationPreferences,
  ProfileRepository,
  ReadOnlyProfileDetails,
} from '../repositories/types';
import { ProfileSettingsScreen } from '../screens/shared/ProfileSettingsScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderProfileSettings(
  props: { profileRepository?: ProfileRepository; isOffline?: boolean } = {},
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
              <ProfileSettingsScreen {...props} />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 10: ProfileSettingsScreen Profile & Preferences', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
    useSessionStore.setState({ session: null, isDevPreview: false });
  });

  it('shows neutral profile without fake data when guest or dev preview, and handles unconnected repo', async () => {
    let rejectProfile!: (err: Error) => void;
    const repo: ProfileRepository = {
      getProfile: jest.fn(
        () =>
          new Promise<ReadOnlyProfileDetails>((_, reject) => {
            rejectProfile = reject;
          })
      ),
      getNotificationPreferences: jest.fn(async () => ({
        announcements: true,
        assignments: true,
        timetableAndAttendance: false,
      })),
      updateNotificationPreferences: jest.fn(),
    };

    useSessionStore.getState().setDevPreviewRole('student');
    const tree = await renderProfileSettings({ profileRepository: repo });
    expect(tree.getByTestId('profile-section-skeleton')).toBeTruthy();

    await act(async () => rejectProfile(new BackendNotConnectedError()));
    await waitFor(() => expect(tree.getByTestId('profile-backend-error')).toBeTruthy());
    expect(tree.getByTestId('profile-display-name').props.children).toBe('Campus Member');
    expect(tree.queryByText('Student Preview')).toBeNull();
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'displays read-only real session/backend fields, persists theme, toggles preferences cleanly, clears cache, and displays app version in %s mode',
    async (mode) => {
      useSessionStore.getState().setSession({
        accessToken: 'real-tok',
        user: {
          id: 'u1',
          fullName: 'Ananya Rao',
          email: 'ananya@hellocampus.edu',
          role: 'student',
          department: 'Computer Science',
          classOrSection: 'II MCA A',
          rollOrStaffId: '25CS101',
        },
      });

      const getProfile = jest.fn(async () => ({
        id: 'u1',
        fullName: 'Ananya Rao',
        email: 'ananya@hellocampus.edu',
        role: 'student' as const,
        department: 'Computer Science',
        classOrSection: 'II MCA A',
        rollOrStaffId: '25CS101',
      }));
      const updateNotificationPreferences = jest.fn(async (next: NotificationPreferences) => next);
      const repo: ProfileRepository = {
        getProfile,
        getNotificationPreferences: jest.fn(async () => ({
          announcements: true,
          assignments: false,
          timetableAndAttendance: true,
        })),
        updateNotificationPreferences,
      };

      const tree = await renderProfileSettings({ profileRepository: repo, isOffline: true }, mode);
      await waitFor(() => expect(tree.getByTestId('profile-readonly-fields')).toBeTruthy());

      expect(tree.getByTestId('profile-settings-offline')).toBeTruthy();
      expect(tree.getByTestId('profile-display-name').props.children).toBe('Ananya Rao');
      expect(tree.getByText('II MCA A')).toBeTruthy();
      expect(tree.getByText('25CS101')).toBeTruthy();
      expect(tree.getByTestId('settings-app-version').props.children).toEqual(['v', '1.0.0']);

      // Theme persistence (toggling to opposite mode so SegmentedControl fires onChange)
      const nextLabel = mode === 'light' ? 'Dark' : 'Light';
      const nextModeValue = mode === 'light' ? 'dark' : 'light';
      await fireEvent.press(
        within(tree.getByTestId('settings-theme-control')).getByText(nextLabel)
      );
      expect(AsyncStorage.setItem).toHaveBeenCalledWith('hello_campus.theme_mode', nextModeValue);

      // Preference toggle confirmed via repository
      await fireEvent.press(tree.getByTestId('pref-switch-assignments'));
      await waitFor(() => expect(tree.getByTestId('prefs-save-success')).toBeTruthy());
      expect(updateNotificationPreferences).toHaveBeenCalledWith({
        announcements: true,
        assignments: true,
        timetableAndAttendance: true,
      });

      // Pull-to-refresh fetches profile again
      const callsBeforeRefresh = getProfile.mock.calls.length;
      const scroll = tree.getByTestId('profile-settings-scroll');
      await act(async () => scroll.props.refreshControl.props.onRefresh());
      await waitFor(() => {
        expect(getProfile).toHaveBeenCalledTimes(callsBeforeRefresh + 1);
        expect(scroll.props.refreshControl.props.refreshing).toBe(false);
      });

      // Clear local cache clears AsyncStorage cache and React Query cache
      await fireEvent.press(tree.getByTestId('settings-clear-cache-row'));
      await waitFor(() => expect(tree.getByTestId('cache-cleared-banner')).toBeTruthy());
      expect(AsyncStorage.removeItem).toHaveBeenCalledWith('hello_campus.cached_profile');

      // Privacy Policy link opens HTTPS URL from MOBILE_LEGAL_URLS
      const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
      await fireEvent.press(tree.getByTestId('settings-privacy-policy-row'));
      expect(openUrlSpy).toHaveBeenCalledWith(
        'https://hello-campus-admin-web.vercel.app/privacy.html'
      );
    }
  );

  it('never fakes preference save when backend fails and hides Dev Design System entry when __DEV__ is false', async () => {
    const repo: ProfileRepository = {
      getProfile: jest.fn(async () => {
        throw new BackendNotConnectedError();
      }),
      getNotificationPreferences: jest.fn(async () => {
        throw new BackendNotConnectedError();
      }),
      updateNotificationPreferences: jest.fn(async () => {
        throw new BackendNotConnectedError();
      }),
    };
    const originalDev = __DEV__;
    (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;

    try {
      const tree = await renderProfileSettings({ profileRepository: repo });
      await waitFor(() => expect(tree.getByTestId('profile-backend-error')).toBeTruthy());
      expect(tree.queryByTestId('settings-dev-design-system')).toBeNull();
      expect(tree.queryByTestId('dev-role-switcher')).toBeNull();

      await fireEvent.press(tree.getByTestId('pref-switch-announcements'));
      await waitFor(() => expect(tree.getByTestId('prefs-save-error')).toBeTruthy());
      expect(tree.queryByTestId('prefs-save-success')).toBeNull();
    } finally {
      (globalThis as unknown as { __DEV__: boolean }).__DEV__ = originalDev;
    }
  });
});
