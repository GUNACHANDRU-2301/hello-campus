import AsyncStorage from '@react-native-async-storage/async-storage';
import { isRunningInExpoGo } from 'expo';
import Constants, { AppOwnership } from 'expo-constants';
import * as Device from 'expo-device';
import {
  AndroidImportance,
  getDevicePushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { apiRequest } from '../api/apiClient';
import { getApiBaseUrl } from '../config/apiConfig';
import type { AuthSession, NotificationTargetKind } from '../repositories/types';

export const PUSH_DEVICE_STORAGE_KEY = 'hello_campus.fcm_registered_device';
export const PUSH_PERMISSION_PROMPTED_KEY = 'hello_campus.push_permission_prompted_v1';

export const ANDROID_NOTIFICATION_CHANNELS = [
  {
    id: 'default',
    name: 'General Notifications',
    importance: AndroidImportance.DEFAULT,
    description: 'General Hello Campus alerts and updates',
  },
  {
    id: 'announcements',
    name: 'Campus Announcements',
    importance: AndroidImportance.HIGH,
    description: 'Urgent notices and campus announcements',
  },
  {
    id: 'assignments',
    name: 'Assignments & Deadlines',
    importance: AndroidImportance.HIGH,
    description: 'New assignments, deadlines, and feedback',
  },
  {
    id: 'academic_updates',
    name: 'Timetable & Attendance',
    importance: AndroidImportance.HIGH,
    description: 'Timetable changes and attendance updates',
  },
] as const;

export interface ParsedPushNotificationPayload {
  readonly targetKind: NotificationTargetKind;
  readonly targetId?: string;
  readonly outboxId?: string;
}

export type PushRegistrationStatus =
  | 'registered'
  | 'already_registered'
  | 'skipped'
  | 'denied'
  | 'unavailable'
  | 'error';

interface StoredRegisteredDevice {
  readonly userId: string;
  readonly token: string;
}

const VALID_TARGET_KINDS = new Set<NotificationTargetKind>([
  'announcement',
  'assignment',
  'attendance',
  'timetable',
  'materials',
  'event',
]);

let foregroundConfigured = false;
let channelsConfigured = false;

/** Configures foreground presentation for incoming FCM notifications. */
export function configureForegroundNotificationHandler(): void {
  if (foregroundConfigured) return;
  foregroundConfigured = true;
  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

/** Returns true when running inside the Expo Go container (unsupported for Android remote FCM). */
export function isRunningInExpoGoEnvironment(): boolean {
  try {
    return isRunningInExpoGo() || Constants.appOwnership === AppOwnership.Expo;
  } catch {
    return Constants.appOwnership === AppOwnership.Expo;
  }
}

/** Strictly validates incoming push notification `data` payloads before navigation. */
export function parsePushNotificationPayload(
  rawData: unknown
): ParsedPushNotificationPayload | null {
  if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
    return null;
  }
  const record = rawData as Record<string, unknown>;
  const rawKind = typeof record.targetKind === 'string' ? record.targetKind.trim().toLowerCase() : '';
  if (!VALID_TARGET_KINDS.has(rawKind as NotificationTargetKind)) {
    return null;
  }

  const sanitizeOptionalId = (value: unknown): string | undefined => {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 128 || /\s/.test(trimmed)) return undefined;
    return trimmed;
  };

  const targetId = sanitizeOptionalId(record.targetId);
  const outboxId = sanitizeOptionalId(record.outboxId);

  return {
    targetKind: rawKind as NotificationTargetKind,
    ...(targetId ? { targetId } : {}),
    ...(outboxId ? { outboxId } : {}),
  };
}

/** Creates Android 8+ notification channels before any permission prompt or token lookup. */
export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsConfigured) return;
  for (const ch of ANDROID_NOTIFICATION_CHANNELS) {
    await setNotificationChannelAsync(ch.id, {
      name: ch.name,
      importance: ch.importance,
      description: ch.description,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#B8F500',
    });
  }
  channelsConfigured = true;
}

/** Requests Android 13+ notification permissions at most once unless already granted. */
export async function ensureNotificationPermissionOnce(): Promise<'granted' | 'denied'> {
  const existing = await getPermissionsAsync();
  if (existing.status === 'granted') {
    return 'granted';
  }
  if (existing.canAskAgain === false) {
    return 'denied';
  }
  try {
    const alreadyPrompted = await AsyncStorage.getItem(PUSH_PERMISSION_PROMPTED_KEY);
    if (alreadyPrompted === 'true') {
      return 'denied';
    }
    await AsyncStorage.setItem(PUSH_PERMISSION_PROMPTED_KEY, 'true');
  } catch {
    // Proceed cleanly if AsyncStorage is temporarily unavailable.
  }

  const requested = await requestPermissionsAsync();
  return requested.status === 'granted' ? 'granted' : 'denied';
}

function isValidDeviceToken(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length >= 10 &&
    value.trim().length <= 512 &&
    !/\s/.test(value.trim())
  );
}

function getDevicePlatform(): 'android' | 'ios' {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}

function getDeviceLabel(): string | undefined {
  const raw = Device.modelName ?? Device.deviceName;
  const trimmed = raw?.trim();
  return trimmed ? trimmed.slice(0, 120) : undefined;
}

async function readStoredDevice(): Promise<StoredRegisteredDevice | null> {
  try {
    const raw = await SecureStore.getItemAsync(PUSH_DEVICE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRegisteredDevice>;
    if (typeof parsed.userId === 'string' && isValidDeviceToken(parsed.token)) {
      return { userId: parsed.userId, token: parsed.token.trim() };
    }
    return null;
  } catch {
    return null;
  }
}

async function saveStoredDevice(record: StoredRegisteredDevice): Promise<void> {
  try {
    await SecureStore.setItemAsync(PUSH_DEVICE_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Non-fatal; backend upsert remains idempotent.
  }
}

function canRegisterForSession(
  session: AuthSession | null,
  isDevPreview: boolean
): session is AuthSession {
  if (!session || isDevPreview || !session.accessToken) return false;
  if (session.user.mustRotatePassword) return false;
  if (isRunningInExpoGoEnvironment()) return false;
  if (Platform.OS === 'web') return false;
  if (!Device.isDevice) return false;
  if (!getApiBaseUrl()) return false;
  return true;
}

/**
 * Registers the device's native FCM token with the backend after login/session restore.
 * Never throws or blocks authentication or normal app usage.
 */
export async function registerPushDeviceForSession(
  session: AuthSession | null,
  isDevPreview: boolean
): Promise<{ readonly status: PushRegistrationStatus }> {
  if (!canRegisterForSession(session, isDevPreview)) {
    return { status: 'skipped' };
  }

  try {
    await ensureAndroidNotificationChannels();
    const permission = await ensureNotificationPermissionOnce();
    if (permission !== 'granted') {
      return { status: 'denied' };
    }

    const pushToken = await getDevicePushTokenAsync();
    if (!isValidDeviceToken(pushToken.data)) {
      return { status: 'unavailable' };
    }
    const token = pushToken.data.trim();
    const stored = await readStoredDevice();
    if (stored && stored.userId === session.user.id && stored.token === token) {
      return { status: 'already_registered' };
    }

    const deviceLabel = getDeviceLabel();
    await apiRequest('/api/v1/notifications/devices', {
      method: 'POST',
      body: {
        token,
        platform: getDevicePlatform(),
        ...(deviceLabel ? { deviceLabel } : {}),
      },
    });
    await saveStoredDevice({ userId: session.user.id, token });
    return { status: 'registered' };
  } catch {
    return { status: 'error' };
  }
}

/** Handles FCM device token rotation via `/api/v1/notifications/devices/refresh`. */
export async function refreshPushDeviceTokenForSession(
  session: AuthSession | null,
  isDevPreview: boolean,
  rawToken: unknown
): Promise<{ readonly status: PushRegistrationStatus }> {
  if (!canRegisterForSession(session, isDevPreview) || !isValidDeviceToken(rawToken)) {
    return { status: 'skipped' };
  }

  try {
    const token = rawToken.trim();
    const stored = await readStoredDevice();
    if (stored && stored.userId === session.user.id && stored.token === token) {
      return { status: 'already_registered' };
    }

    const previousToken =
      stored && stored.userId === session.user.id && stored.token !== token
        ? stored.token
        : undefined;
    const deviceLabel = getDeviceLabel();

    await apiRequest('/api/v1/notifications/devices/refresh', {
      method: 'POST',
      body: {
        token,
        ...(previousToken ? { previousToken } : {}),
        platform: getDevicePlatform(),
        ...(deviceLabel ? { deviceLabel } : {}),
      },
    });
    await saveStoredDevice({ userId: session.user.id, token });
    return { status: 'registered' };
  } catch {
    return { status: 'error' };
  }
}

/**
 * Unregisters only the active user's own stored FCM token before logout clears auth tokens.
 * Never unregisters another user's token and never fails logout.
 */
export async function unregisterPushDeviceForUser(
  expectedUserId: string | undefined
): Promise<{ readonly unregistered: boolean }> {
  if (!expectedUserId) {
    return { unregistered: false };
  }
  const stored = await readStoredDevice();
  if (!stored || stored.userId !== expectedUserId) {
    return { unregistered: false };
  }

  let unregistered = false;
  try {
    if (getApiBaseUrl()) {
      await apiRequest('/api/v1/notifications/devices/unregister', {
        method: 'POST',
        body: { token: stored.token },
      });
      unregistered = true;
    }
  } catch {
    // Best-effort unregister; logout must always proceed cleanly.
  } finally {
    try {
      await SecureStore.deleteItemAsync(PUSH_DEVICE_STORAGE_KEY);
    } catch {
      // Ignore cleanup errors.
    }
  }
  return { unregistered };
}

/** Resets in-memory setup guards (for Jest tests only). */
export function resetPushSetupStateForTests(): void {
  foregroundConfigured = false;
  channelsConfigured = false;
}
