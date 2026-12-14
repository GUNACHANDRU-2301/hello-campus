import React from 'react';
import { Linking } from 'react-native';

import {
  Banner,
  Button,
  Card,
  Divider,
  HStack,
  ListItem,
  SectionHeader,
  SegmentedControl,
  Switch,
  Text,
  VStack,
} from '../../components';
import { MOBILE_LEGAL_URLS } from '../../config/legalUrls';
import type { NotificationPreferences } from '../../repositories/types';
import { type ThemeMode, useTheme } from '../../theme';
import { parseSafeHttpsUrl } from '../../utils/urlValidator';
import { ThemeAccentPicker } from './ThemeAccentPicker';

const appConfig = require('../../../app.json') as {
  readonly expo?: { readonly name?: string; readonly version?: string };
};

const THEME_OPTIONS = [
  { label: 'Light', value: 'light' as const },
  { label: 'Dark', value: 'dark' as const },
  { label: 'System', value: 'system' as const },
];

export interface SettingsPreferencesSectionProps {
  readonly preferences: NotificationPreferences | null;
  readonly isPrefsLoading: boolean;
  readonly isSavingPrefs: boolean;
  readonly prefsError: string | null;
  readonly prefsSuccess: string | null;
  readonly cacheNotice: string | null;
  readonly onTogglePreference: (key: keyof NotificationPreferences) => void;
  readonly onClearCache: () => void;
  readonly onOpenDesignSystem?: () => void;
}

/** Theme switcher, repository-backed notification toggles, cache control, and app info. */
export function SettingsPreferencesSection({
  preferences,
  isPrefsLoading,
  isSavingPrefs,
  prefsError,
  prefsSuccess,
  cacheNotice,
  onTogglePreference,
  onClearCache,
  onOpenDesignSystem,
}: SettingsPreferencesSectionProps) {
  const { mode, setMode } = useTheme();
  const appName = appConfig.expo?.name ?? 'Hello Campus';
  const appVersion = appConfig.expo?.version ?? '1.0.0';

  const prefs = preferences ?? {
    announcements: false,
    assignments: false,
    timetableAndAttendance: false,
  };

  return (
    <VStack gap={20}>
      <VStack gap={8}>
        <SectionHeader title="Appearance" subtitle="Persisted automatically on this device" />
        <Card variant="elevated" padding={16}>
          <VStack gap={16}>
            <SegmentedControl<ThemeMode>
              testID="settings-theme-control"
              options={THEME_OPTIONS}
              value={mode}
              onChange={setMode}
            />
            <ThemeAccentPicker />
          </VStack>
        </Card>
      </VStack>

      <VStack gap={8} testID="settings-notification-prefs">
        <SectionHeader
          title="Notification Preferences"
          subtitle="Saved via backend repository (FCM requires a custom dev build, not Expo Go)"
        />
        <Card variant="elevated" padding={16}>
          <VStack gap={8}>
            <Switch
              testID="pref-switch-announcements"
              label="Announcements & Alerts"
              description="Urgent and pinned campus notices"
              value={prefs.announcements}
              disabled={isPrefsLoading || isSavingPrefs}
              onValueChange={() => onTogglePreference('announcements')}
            />
            <Divider />
            <Switch
              testID="pref-switch-assignments"
              label="Assignment Deadlines"
              description="New tasks and submission reminders"
              value={prefs.assignments}
              disabled={isPrefsLoading || isSavingPrefs}
              onValueChange={() => onTogglePreference('assignments')}
            />
            <Divider />
            <Switch
              testID="pref-switch-timetable"
              label="Timetable & Attendance"
              description="Day-Order changes and low-attendance alerts"
              value={prefs.timetableAndAttendance}
              disabled={isPrefsLoading || isSavingPrefs}
              onValueChange={() => onTogglePreference('timetableAndAttendance')}
            />

            {prefsError ? (
              <Banner
                testID="prefs-save-error"
                tone="danger"
                title="Could not update preferences"
                message={prefsError}
              />
            ) : null}

            {prefsSuccess ? (
              <Banner
                testID="prefs-save-success"
                tone="success"
                title="Preferences updated"
                message={prefsSuccess}
              />
            ) : null}
          </VStack>
        </Card>
      </VStack>

      <VStack gap={8}>
        <SectionHeader title="Storage & App Info" />
        <Card variant="elevated" padding={12}>
          <VStack gap={4}>
            <ListItem
              testID="settings-clear-cache-row"
              leadingIcon="trash-2"
              title="Clear local cache"
              subtitle="Reset cached queries without signing out"
              trailing={<Button variant="ghost" size="sm" label="Clear" onPress={onClearCache} />}
              onPress={onClearCache}
            />
            {cacheNotice ? (
              <Banner testID="cache-cleared-banner" tone="success" title={cacheNotice} />
            ) : null}
            <Divider />
            <ListItem
              testID="settings-about-row"
              leadingIcon="info"
              title={`About ${appName}`}
              subtitle="Official campus academic & operations companion"
              trailing={
                <Text variant="label" tone="accent" testID="settings-app-version">
                  v{appVersion}
                </Text>
              }
            />
            <Divider />
            <ListItem
              testID="settings-privacy-policy-row"
              leadingIcon="file-text"
              title="Privacy Policy"
              subtitle="Data practices & account deletion request details"
              showChevron
              onPress={() => {
                const parsed = parseSafeHttpsUrl(MOBILE_LEGAL_URLS.privacyPolicy);
                if (parsed) {
                  void Linking.openURL(parsed.href);
                }
              }}
            />
            {__DEV__ && onOpenDesignSystem ? (
              <>
                <Divider />
                <ListItem
                  testID="settings-dev-design-system"
                  leadingIcon="sparkles"
                  title="Design System (Dev)"
                  subtitle="Component library & contrast audit showcase"
                  showChevron
                  onPress={onOpenDesignSystem}
                />
              </>
            ) : null}
          </VStack>
        </Card>
        <HStack justify="center">
          <Text variant="caption" tone="disabled">
            {appName} · Version {appVersion}
          </Text>
        </HStack>
      </VStack>
    </VStack>
  );
}
