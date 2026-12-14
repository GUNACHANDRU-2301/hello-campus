import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Text as RNText, Vibration } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  AttendanceRing,
  Button,
  StatTile,
  TextInput,
  TimetableSlot,
  ToastProvider,
} from '../components';
import { RootNavigator } from '../navigation/RootNavigator';
import type { ProfileRepository, UserRole } from '../repositories/types';
import { ProfileSettingsScreen } from '../screens/shared/ProfileSettingsScreen';
import { useSessionStore } from '../store/sessionStore';
import {
  ACCENT_COLOR_PRESETS,
  type AccentColorId,
  THEME_ACCENT_STORAGE_KEY,
  ThemeProvider,
  useTheme,
} from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function makeOfflineProfileRepo(): ProfileRepository {
  return {
    getProfile: jest.fn(async () => ({
      id: 'u-1',
      fullName: 'Ananya Rao',
      email: 'ananya@campus.edu',
      role: 'student' as const,
      department: 'CSE',
      classOrSection: 'III CSE A',
      rollOrStaffId: '25CS101',
    })),
    getNotificationPreferences: jest.fn(async () => ({
      announcements: true,
      assignments: true,
      timetableAndAttendance: true,
    })),
    updateNotificationPreferences: jest.fn(async (prefs) => prefs),
  };
}

function ActiveAccentComponentsProbe() {
  const { isThemeLoaded, theme } = useTheme();
  return (
    <>
      <RNText testID="probe-loaded">{isThemeLoaded ? 'loaded' : 'loading'}</RNText>
      <RNText testID="probe-mode">{theme.resolvedMode}</RNText>
      <Button testID="probe-primary-btn" label="Primary Action" onPress={() => undefined} />
      <TextInput
        testID="probe-focused-input"
        containerTestID="probe-input-wrap"
        label="Notes"
      />
      <StatTile testID="probe-stat-tile" label="Attendance" value="92%" tone="darkAccent" />
      <AttendanceRing testID="probe-ring-ok" percentage={88} />
      <AttendanceRing testID="probe-ring-low" percentage={62} />
      <TimetableSlot
        testID="probe-live-slot"
        periodNumber={1}
        courseTitle="Distributed Systems"
        startTime="09:00"
        endTime="09:50"
        room="CS-204"
        isCurrent
      />
    </>
  );
}

describe('Phase 2E: Accent Color Customization', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    useSessionStore.setState({
      session: {
        accessToken: 'acc-1',
        user: {
          id: 'u-1',
          fullName: 'Ananya Rao',
          email: 'ananya@campus.edu',
          role: 'student',
          department: 'CSE',
        },
      },
      isDevPreview: false,
      sessionStatus: 'authenticated_verified',
      isSessionOffline: false,
      authEpoch: 1,
    });
  });

  it.each(['light', 'dark'] as const)(
    'switches across all 8 preset swatches in %s mode, shows checkmark + live preview, resets cleanly, and stays offline without vibration or logout',
    async (mode) => {
      const vibrationSpy = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

      const tree = await render(
        <SafeAreaProvider initialMetrics={SAFE_METRICS}>
          <QueryClientProvider client={qc}>
            <ThemeProvider initialMode={mode}>
              <ToastProvider>
                <NavigationContainer>
                  <ProfileSettingsScreen profileRepository={makeOfflineProfileRepo()} isOffline />
                </NavigationContainer>
              </ToastProvider>
            </ThemeProvider>
          </QueryClientProvider>
        </SafeAreaProvider>
      );

      await waitFor(() => expect(tree.getByTestId('profile-readonly-fields')).toBeTruthy());
      expect(tree.getByTestId('settings-accent-picker')).toBeTruthy();
      expect(tree.getByTestId('accent-swatch-check-lime')).toBeTruthy();

      for (const preset of ACCENT_COLOR_PRESETS) {
        await fireEvent.press(tree.getByTestId(`accent-swatch-${preset.id}`));

        expect(tree.getByTestId(`accent-swatch-check-${preset.id}`)).toBeTruthy();
        expect(tree.getByTestId('settings-accent-live-preview')).toBeTruthy();
        expect(tree.getByTestId('accent-preview-progress-fill').props.style).toEqual(
          expect.arrayContaining([expect.objectContaining({ backgroundColor: preset.hex })])
        );
        expect(tree.getByTestId('accent-preview-button').props.style).toEqual(
          expect.arrayContaining([expect.objectContaining({ backgroundColor: preset.hex })])
        );
        expect(AsyncStorage.setItem).toHaveBeenCalledWith(THEME_ACCENT_STORAGE_KEY, preset.id);
      }

      await fireEvent.press(tree.getByTestId('settings-accent-reset'));
      expect(tree.getByTestId('accent-swatch-check-lime')).toBeTruthy();
      expect(
        tree.getByTestId('settings-accent-active-label').props.children.join('')
      ).toContain('Original Lime');
      expect(useSessionStore.getState().session?.user.id).toBe('u-1');

      expect(Haptics.selectionAsync).not.toHaveBeenCalled();
      expect(Haptics.impactAsync).not.toHaveBeenCalled();
      expect(vibrationSpy).not.toHaveBeenCalled();
      vibrationSpy.mockRestore();
    }
  );

  it('persists selected accent across restarts in Settings', async () => {
    await AsyncStorage.setItem(THEME_ACCENT_STORAGE_KEY, 'ocean');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

    const tree = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <QueryClientProvider client={qc}>
          <ThemeProvider initialMode="light">
            <ToastProvider>
              <NavigationContainer>
                <ProfileSettingsScreen profileRepository={makeOfflineProfileRepo()} />
              </NavigationContainer>
            </ToastProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    );

    await waitFor(() => expect(tree.getByTestId('profile-readonly-fields')).toBeTruthy());
    await waitFor(() => expect(tree.getByTestId('accent-swatch-check-ocean')).toBeTruthy());
    expect(tree.getByTestId('accent-preview-button').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ backgroundColor: '#60A5FA' })])
    );
  });

  it('falls back safely to Original Lime on invalid stored accent values', async () => {
    await AsyncStorage.setItem(THEME_ACCENT_STORAGE_KEY, 'invalid-color');

    const tree = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider initialMode="dark">
          <ActiveAccentComponentsProbe />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await waitFor(() => expect(tree.getByTestId('probe-loaded').props.children).toBe('loaded'));
    expect(tree.getByTestId('probe-primary-btn').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ backgroundColor: '#B8F500' })])
    );
  });

  it('applies custom accent across buttons, focused inputs, progress ring, stat tiles, and timetable highlights while keeping semantic status colors', async () => {
    const tree = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider initialMode="light" initialAccentId={'emerald' satisfies AccentColorId}>
          <ActiveAccentComponentsProbe />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await waitFor(() => expect(tree.getByTestId('probe-loaded').props.children).toBe('loaded'));
    expect(tree.getByTestId('probe-primary-btn').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ backgroundColor: '#34D399' })])
    );

    await fireEvent(tree.getByTestId('probe-focused-input'), 'focus');
    const inputWrapJson = JSON.stringify(tree.getByTestId('probe-input-wrap').toJSON());
    expect(inputWrapJson).toContain('#059669');
    expect(JSON.stringify(tree.getByTestId('probe-ring-low').toJSON())).toContain('#991B1B');
    expect(JSON.stringify(tree.getByTestId('probe-ring-ok').toJSON())).toContain('4281652121');
    expect(JSON.stringify(tree.getByTestId('probe-live-slot').toJSON())).toContain('#E6F6EC');
  });

  it.each(['student', 'faculty', 'admin'] as readonly UserRole[])(
    'applies custom persisted accent consistently for %s role',
    async (role) => {
      await AsyncStorage.setItem(THEME_ACCENT_STORAGE_KEY, 'purple');
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

      useSessionStore.setState({
        session: {
          accessToken: `acc-${role}`,
          user: {
            id: `u-${role}`,
            fullName: `${role} User`,
            email: `${role}@campus.edu`,
            role,
            department: 'CSE',
          },
        },
        isDevPreview: false,
        sessionStatus: 'authenticated_verified',
        isSessionOffline: false,
        authEpoch: 1,
      });

      const tree = await render(
        <SafeAreaProvider initialMetrics={SAFE_METRICS}>
          <QueryClientProvider client={qc}>
            <ThemeProvider initialMode="light">
              <ToastProvider>
                <RootNavigator />
              </ToastProvider>
            </ThemeProvider>
          </QueryClientProvider>
        </SafeAreaProvider>
      );

      if (role === 'student') {
        await waitFor(() =>
          expect(tree.getByTestId('tab-StudentHomeTab').props.style).toEqual(
            expect.arrayContaining([expect.objectContaining({ backgroundColor: '#A78BFA' })])
          )
        );
      } else if (role === 'faculty') {
        await waitFor(() =>
          expect(tree.getByTestId('tab-FacultyHomeTab').props.style).toEqual(
            expect.arrayContaining([expect.objectContaining({ backgroundColor: '#A78BFA' })])
          )
        );
      } else {
        await waitFor(() => expect(tree.getByTestId('admin-web-portal-screen')).toBeTruthy());
      }
    }
  );
});
