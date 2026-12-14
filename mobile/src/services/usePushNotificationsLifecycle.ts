import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';
import type { QueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { resolveNotificationTabRoute } from '../features/announcements/announcementHelpers';
import type { AppStackParamList } from '../navigation/types';
import type { AuthSession, UserRole } from '../repositories/types';
import { useSessionStore } from '../store/sessionStore';
import {
  isRunningInExpoGoEnvironment,
  type ParsedPushNotificationPayload,
  parsePushNotificationPayload,
  refreshPushDeviceTokenForSession,
  registerPushDeviceForSession,
} from './pushNotifications';

interface PendingNotificationTap {
  readonly id: string;
  readonly payload: ParsedPushNotificationPayload;
}

/** Navigates safely to the validated target screen inside the authenticated `AppStack`. */
export function navigateFromPushPayload(
  navigationRef: NavigationContainerRefWithCurrent<AppStackParamList>,
  payload: ParsedPushNotificationPayload,
  role: UserRole
): void {
  if (!navigationRef.isReady()) return;

  if (payload.targetKind === 'announcement') {
    navigationRef.navigate('Announcements', { initialSection: 'announcements' });
    return;
  }
  if (payload.targetKind === 'event') {
    if (payload.targetId) {
      navigationRef.navigate('EventDetails', { eventId: payload.targetId });
    } else {
      navigationRef.navigate('Events');
    }
    return;
  }
  if (payload.targetKind === 'materials') {
    navigationRef.navigate('Materials');
    return;
  }
  navigationRef.navigate('MainTabs', {
    screen: resolveNotificationTabRoute(payload.targetKind, role),
  } as never);
}

/**
 * Registers the native FCM token after authenticated login/session restore,
 * listens for token rotation, and refreshes query caches on foreground arrival.
 */
export function useFcmRegistrationLifecycle(queryClient: QueryClient): void {
  const session = useSessionStore((s) => s.session);
  const isDevPreview = useSessionStore((s) => s.isDevPreview);

  useEffect(() => {
    if (!session || isDevPreview || session.user.mustRotatePassword) {
      return;
    }

    void registerPushDeviceForSession(session, isDevPreview);

    if (Platform.OS === 'web' || isRunningInExpoGoEnvironment()) {
      return;
    }

    const tokenSub = Notifications.addPushTokenListener((nextToken) => {
      void refreshPushDeviceTokenForSession(session, isDevPreview, nextToken.data);
    });

    const receivedSub = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['announcements'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['student-home'] });
      void queryClient.invalidateQueries({ queryKey: ['faculty-home'] });
      void queryClient.invalidateQueries({ queryKey: ['student', 'home'] });
      void queryClient.invalidateQueries({ queryKey: ['faculty', 'home'] });
    });

    return () => {
      tokenSub.remove();
      receivedSub.remove();
    };
  }, [isDevPreview, queryClient, session]);
}

/**
 * Captures notification taps from background, foreground, and terminated app launches
 * (`getLastNotificationResponseAsync`) and navigates only once auth + navigation are ready.
 */
export function useNotificationTapNavigation(options: {
  readonly navigationRef: NavigationContainerRefWithCurrent<AppStackParamList>;
  readonly isNavReady: boolean;
  readonly session: AuthSession | null;
}): void {
  const { navigationRef, isNavReady, session } = options;
  const handledIdsRef = useRef(new Set<string>());
  const [pendingTap, setPendingTap] = useState<PendingNotificationTap | null>(null);

  useEffect(() => {
    let active = true;

    const enqueueResponse = (response: Notifications.NotificationResponse | null | undefined) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (handledIdsRef.current.has(id)) return;
      const parsed = parsePushNotificationPayload(response.notification.request.content.data);
      if (!parsed) return;
      setPendingTap({ id, payload: parsed });
    };

    Notifications.getLastNotificationResponseAsync()
      .then((last) => {
        if (active) enqueueResponse(last);
      })
      .catch(() => {
        // Ignore cold-start notification read failures safely.
      });

    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      enqueueResponse(response);
    });

    return () => {
      active = false;
      responseSub.remove();
    };
  }, []);

  useEffect(() => {
    if (!pendingTap) return;
    if (!session || session.user.mustRotatePassword || session.user.role === 'admin') return;
    if (!isNavReady || !navigationRef.isReady()) return;
    if (handledIdsRef.current.has(pendingTap.id)) {
      setPendingTap(null);
      return;
    }

    handledIdsRef.current.add(pendingTap.id);
    navigateFromPushPayload(navigationRef, pendingTap.payload, session.user.role);
    setPendingTap(null);
  }, [isNavReady, navigationRef, pendingTap, session]);
}
