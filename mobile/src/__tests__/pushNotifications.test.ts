import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Expo from 'expo';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { apiRequest } from '../api/apiClient';
import { defaultAuthRepository } from '../repositories/authRepository';
import type { AuthSession } from '../repositories/types';
import {
  ANDROID_NOTIFICATION_CHANNELS,
  configureForegroundNotificationHandler,
  parsePushNotificationPayload,
  PUSH_DEVICE_STORAGE_KEY,
  PUSH_PERMISSION_PROMPTED_KEY,
  refreshPushDeviceTokenForSession,
  registerPushDeviceForSession,
  resetPushSetupStateForTests,
  unregisterPushDeviceForUser,
} from '../services/pushNotifications';
import { useSessionStore } from '../store/sessionStore';

jest.mock('expo', () => {
  const actual = jest.requireActual('expo');
  return {
    ...actual,
    isRunningInExpoGo: jest.fn(() => false),
  };
});

jest.mock('../api/apiClient', () => ({
  apiRequest: jest.fn(),
}));

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;

const STUDENT_SESSION: AuthSession = {
  accessToken: 'acc-live-1',
  user: {
    id: 'user-stu-1',
    fullName: 'Ananya Rao',
    email: 'ananya@campus.edu',
    role: 'student',
    department: 'MCA',
    mustRotatePassword: false,
  },
};

describe('Mobile FCM Push Notifications Service', () => {
  const prevApiUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalPlatformOs = Platform.OS;

  beforeEach(async () => {
    jest.clearAllMocks();
    resetPushSetupStateForTests();
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://hello-campus.onrender.com';
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    (Device as { isDevice: boolean }).isDevice = true;
    (Expo.isRunningInExpoGo as jest.Mock).mockReturnValue(false);
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({
      status: 'granted',
      granted: true,
      canAskAgain: true,
    });
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValue({
      status: 'granted',
      granted: true,
      canAskAgain: true,
    });
    (Notifications.getDevicePushTokenAsync as jest.Mock).mockResolvedValue({
      type: 'android',
      data: 'mock-fcm-device-token-12345',
    });
    useSessionStore.setState({ session: STUDENT_SESSION, isDevPreview: false });
    await AsyncStorage.clear();
    await SecureStore.deleteItemAsync(PUSH_DEVICE_STORAGE_KEY);
    await SecureStore.deleteItemAsync('hello_campus.access_token');
    await SecureStore.deleteItemAsync('hello_campus.refresh_token');
  });

  afterAll(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = prevApiUrl;
    Object.defineProperty(Platform, 'OS', { value: originalPlatformOs, configurable: true });
  });

  it('configures foreground notification handler with banner, list, sound, and badge', async () => {
    configureForegroundNotificationHandler();
    expect(Notifications.setNotificationHandler).toHaveBeenCalledTimes(1);
    const arg = (Notifications.setNotificationHandler as jest.Mock).mock.calls[0]?.[0];
    await expect(arg.handleNotification({})).resolves.toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    });
  });

  it('strictly validates push payloads before navigation', () => {
    expect(parsePushNotificationPayload(null)).toBeNull();
    expect(parsePushNotificationPayload([])).toBeNull();
    expect(parsePushNotificationPayload({ targetKind: 'unknown' })).toBeNull();
    expect(
      parsePushNotificationPayload({
        targetKind: 'ASSIGNMENT',
        targetId: '11111111-1111-4111-8111-111111111111',
      })
    ).toEqual({
      targetKind: 'assignment',
      targetId: '11111111-1111-4111-8111-111111111111',
    });
    expect(
      parsePushNotificationPayload({
        targetKind: 'announcement',
        targetId: 'bad id with spaces',
      })
    ).toEqual({
      targetKind: 'announcement',
    });
  });

  it('skips registration when unauthenticated, dev preview, mustRotatePassword, Expo Go, or simulator', async () => {
    await expect(registerPushDeviceForSession(null, false)).resolves.toEqual({ status: 'skipped' });
    await expect(registerPushDeviceForSession(STUDENT_SESSION, true)).resolves.toEqual({
      status: 'skipped',
    });
    await expect(
      registerPushDeviceForSession(
        { ...STUDENT_SESSION, user: { ...STUDENT_SESSION.user, mustRotatePassword: true } },
        false
      )
    ).resolves.toEqual({ status: 'skipped' });

    (Expo.isRunningInExpoGo as jest.Mock).mockReturnValueOnce(true);
    await expect(registerPushDeviceForSession(STUDENT_SESSION, false)).resolves.toEqual({
      status: 'skipped',
    });

    (Device as { isDevice: boolean }).isDevice = false;
    await expect(registerPushDeviceForSession(STUDENT_SESSION, false)).resolves.toEqual({
      status: 'skipped',
    });
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it('creates Android channels before requesting permission once, registers native FCM token, and avoids duplicate prompt', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      status: 'undetermined',
      granted: false,
      canAskAgain: true,
    });
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      status: 'denied',
      granted: false,
      canAskAgain: true,
    });

    const first = await registerPushDeviceForSession(STUDENT_SESSION, false);
    expect(first).toEqual({ status: 'denied' });
    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledTimes(
      ANDROID_NOTIFICATION_CHANNELS.length
    );
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    await expect(AsyncStorage.getItem(PUSH_PERMISSION_PROMPTED_KEY)).resolves.toBe('true');

    // Second attempt must NOT re-prompt the user after prior denial
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      status: 'undetermined',
      granted: false,
      canAskAgain: true,
    });
    const second = await registerPushDeviceForSession(STUDENT_SESSION, false);
    expect(second).toEqual({ status: 'denied' });
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);

    // Once granted in OS settings, registers native FCM token without prompting
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      status: 'granted',
      granted: true,
      canAskAgain: true,
    });
    mockApiRequest.mockResolvedValueOnce({ device: { id: 'dev-1', isActive: true } });

    const third = await registerPushDeviceForSession(STUDENT_SESSION, false);
    expect(third).toEqual({ status: 'registered' });
    expect(Notifications.getDevicePushTokenAsync).toHaveBeenCalledTimes(1);
    expect(mockApiRequest).toHaveBeenCalledWith('/api/v1/notifications/devices', {
      method: 'POST',
      body: {
        token: 'mock-fcm-device-token-12345',
        platform: 'android',
        deviceLabel: 'Test Android Device',
      },
    });
  });

  it('handles missing Firebase config or network errors gracefully without throwing', async () => {
    (Notifications.getDevicePushTokenAsync as jest.Mock).mockRejectedValueOnce(
      new Error('Default FirebaseApp is not initialized')
    );
    await expect(registerPushDeviceForSession(STUDENT_SESSION, false)).resolves.toEqual({
      status: 'error',
    });

    (Notifications.getDevicePushTokenAsync as jest.Mock).mockResolvedValueOnce({
      type: 'android',
      data: 'mock-fcm-token-99999',
    });
    mockApiRequest.mockRejectedValueOnce(new Error('Network unavailable'));
    await expect(registerPushDeviceForSession(STUDENT_SESSION, false)).resolves.toEqual({
      status: 'error',
    });
  });

  it('refreshes rotated tokens and safely unregisters only own token on logout', async () => {
    mockApiRequest.mockResolvedValue({ ok: true });

    await registerPushDeviceForSession(STUDENT_SESSION, false);
    await refreshPushDeviceTokenForSession(STUDENT_SESSION, false, 'rotated-fcm-token-67890');
    expect(mockApiRequest).toHaveBeenCalledWith('/api/v1/notifications/devices/refresh', {
      method: 'POST',
      body: {
        token: 'rotated-fcm-token-67890',
        previousToken: 'mock-fcm-device-token-12345',
        platform: 'android',
        deviceLabel: 'Test Android Device',
      },
    });

    // Different user must NEVER unregister User 1's stored token
    const crossUser = await unregisterPushDeviceForUser('other-user-id');
    expect(crossUser).toEqual({ unregistered: false });
    expect(await SecureStore.getItemAsync(PUSH_DEVICE_STORAGE_KEY)).toContain(
      'rotated-fcm-token-67890'
    );

    // Logout for active user unregisters own token BEFORE auth/logout and clears tokens even if API fails
    mockApiRequest.mockClear();
    await SecureStore.setItemAsync('hello_campus.access_token', 'acc-live-1');
    await SecureStore.setItemAsync('hello_campus.refresh_token', 'ref-live-1');
    mockApiRequest.mockRejectedValueOnce(new Error('Offline'));

    await defaultAuthRepository.logout();
    expect(mockApiRequest).toHaveBeenNthCalledWith(1, '/api/v1/notifications/devices/unregister', {
      method: 'POST',
      body: { token: 'rotated-fcm-token-67890' },
    });
    expect(mockApiRequest).toHaveBeenNthCalledWith(2, '/api/v1/auth/logout', {
      method: 'POST',
      body: { refreshToken: 'ref-live-1' },
    });
    await expect(SecureStore.getItemAsync(PUSH_DEVICE_STORAGE_KEY)).resolves.toBeNull();
    await expect(SecureStore.getItemAsync('hello_campus.access_token')).resolves.toBeNull();
  });
});
