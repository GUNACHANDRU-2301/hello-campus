import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { clearTokens } from '../../api/tokenStorage';
import { useToast } from '../../components';
import { defaultAuthRepository } from '../../repositories/authRepository';
import { defaultProfileRepository } from '../../repositories/campusRepositories';
import type {
  AuthRepository,
  NotificationPreferences,
  ProfileRepository,
} from '../../repositories/types';
import { useSessionStore } from '../../store/sessionStore';
import { useUiStore } from '../../store/uiStore';
import { usePasswordChange, useProfileQueries } from './usePasswordChange';

const CACHE_STORAGE_KEYS = ['hello_campus.cached_profile'] as const;

export interface UseProfileSettingsOptions {
  readonly authRepository?: AuthRepository;
  readonly profileRepository?: ProfileRepository;
  readonly onLoggedOut?: () => void;
}

/**
 * Coordinates Screen 10 (Profile + Settings): read-only profile fields, notification preference
 * mutations, local cache clearing, password change, and fail-safe logout.
 */
export function useProfileSettings({
  authRepository = defaultAuthRepository,
  profileRepository = defaultProfileRepository,
  onLoggedOut,
}: UseProfileSettingsOptions = {}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const session = useSessionStore((s) => s.session);
  const isDevPreview = useSessionStore((s) => s.isDevPreview);
  const clearSession = useSessionStore((s) => s.clearSession);
  const dismissOnboarding = useUiStore((s) => s.dismissOnboarding);

  const hasRealSession = Boolean(session && !isDevPreview);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [prefsSuccess, setPrefsSuccess] = useState<string | null>(null);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);
  const isLoggingOutRef = useRef(false);

  const { profileQuery, prefsQuery } = useProfileQueries(profileRepository, hasRealSession);

  const updatePrefsMutation = useMutation({
    mutationFn: (next: NotificationPreferences) =>
      profileRepository.updateNotificationPreferences(next),
    onSuccess: (confirmed) => {
      queryClient.setQueryData(
        ['notification-preferences', hasRealSession ? 'auth' : 'guest'],
        confirmed
      );
      setPrefsError(null);
      const msg = 'Notification preferences saved.';
      setPrefsSuccess(msg);
      showToast({ tone: 'success', message: msg });
    },
    onError: (err) => {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not save preference.';
      setPrefsError(msg);
      setPrefsSuccess(null);
      showToast({ tone: 'danger', message: msg });
    },
  });

  const togglePreference = (key: keyof NotificationPreferences) => {
    if (updatePrefsMutation.isPending) return;
    const current = prefsQuery.data ?? {
      announcements: false,
      assignments: false,
      timetableAndAttendance: false,
    };
    setPrefsError(null);
    setPrefsSuccess(null);
    updatePrefsMutation.mutate({ ...current, [key]: !current[key] });
  };

  const clearLocalCache = async () => {
    try {
      await AsyncStorage.removeItem('hello_campus.cached_profile');
    } catch {
      // Cache removal error shouldn't stop in-memory cache clearing.
    }
    queryClient.clear();
    const msg = 'Local cache cleared.';
    setCacheNotice(msg);
    showToast({ tone: 'success', message: msg });
  };

  const logout = async () => {
    if (isLoggingOutRef.current || isLoggingOut) return;
    isLoggingOutRef.current = true;
    setIsLoggingOut(true);
    setLogoutNotice(null);

    let backendUnreachable = false;
    try {
      await authRepository.logout();
    } catch {
      backendUnreachable = true;
    } finally {
      try {
        await Promise.all([clearTokens(), AsyncStorage.multiRemove([...CACHE_STORAGE_KEYS])]);
      } catch {
        // Storage cleanup error must never retain active in-memory session.
      }
      queryClient.clear();
      dismissOnboarding();
      clearSession();
      isLoggingOutRef.current = false;
      setIsLoggingOut(false);

      const message = backendUnreachable
        ? 'Backend unreachable. Local session and tokens cleared safely.'
        : 'Signed out cleanly.';
      setLogoutNotice(message);
      showToast({ tone: backendUnreachable ? 'warning' : 'success', message });
      onLoggedOut?.();
    }
  };

  const passwordState = usePasswordChange(authRepository);

  const profileErrorMessage =
    profileQuery.error instanceof Error && profileQuery.error.message
      ? profileQuery.error.message
      : 'Server not connected.';

  return {
    hasRealSession,
    sessionUser: hasRealSession && session ? session.user : null,
    isDevPreview,
    backendProfile: hasRealSession ? (profileQuery.data ?? null) : null,
    isProfileLoading: profileQuery.isLoading,
    isProfileError: profileQuery.isError,
    profileErrorMessage,
    preferences: prefsQuery.data ?? null,
    isPrefsLoading: prefsQuery.isLoading,
    isPrefsError: prefsQuery.isError,
    isSavingPrefs: updatePrefsMutation.isPending,
    prefsError,
    prefsSuccess,
    togglePreference,
    clearLocalCache,
    cacheNotice,
    logout,
    isLoggingOut,
    logoutNotice,
    refetchAll: async () => {
      await Promise.all([profileQuery.refetch(), prefsQuery.refetch()]);
    },
    isRefetching:
      (profileQuery.isRefetching || prefsQuery.isRefetching) &&
      !profileQuery.isLoading &&
      !prefsQuery.isLoading,
    ...passwordState,
  };
}
