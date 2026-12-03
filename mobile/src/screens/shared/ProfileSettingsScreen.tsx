import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Banner,
  Button,
  HStack,
  Logo,
  OfflineBanner,
  RefreshControl,
  Text,
  VStack,
} from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';
import { ChangePasswordCard } from '../../features/settings/ChangePasswordCard';
import { ProfileSectionCard } from '../../features/settings/ProfileSectionCard';
import { SettingsPreferencesSection } from '../../features/settings/SettingsPreferencesSection';
import { useProfileSettings } from '../../features/settings/useProfileSettings';
import type { AuthRepository, ProfileRepository } from '../../repositories/types';
import { useTheme } from '../../theme';

export interface ProfileSettingsScreenProps {
  readonly authRepository?: AuthRepository;
  readonly profileRepository?: ProfileRepository;
  readonly isOffline?: boolean;
  readonly onLoggedOut?: () => void;
}

/**
 * Screen 10 (Profile + Settings): Read-only session/backend identity, theme persistence,
 * notification preference repository toggles, cache clear, change password, fail-safe logout,
 * and __DEV__-only Design System entry.
 */
export function ProfileSettingsScreen({
  authRepository,
  profileRepository,
  isOffline = false,
  onLoggedOut,
}: ProfileSettingsScreenProps) {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const insets = useSafeAreaInsets();
  const nav = navigation as { navigate: (route: string) => void };

  const state = useProfileSettings({ authRepository, profileRepository, onLoggedOut });

  return (
    <SafeAreaView
      testID="profile-settings-screen"
      edges={['left', 'right', 'bottom']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        testID="profile-settings-scroll"
        refreshControl={
          <RefreshControl
            refreshing={state.isRefetching}
            onRefresh={() => void state.refetchAll()}
          />
        }
        contentContainerStyle={{
          padding: spacing[16],
          paddingBottom: insets.bottom + spacing[24],
          gap: spacing[20],
        }}
      >
        <HStack justify="space-between">
          <Logo variant="mark" size={28} enforceClearSpace={false} />
          <Text variant="caption" tone="accent">
            ACCOUNT & SETTINGS
          </Text>
        </HStack>

        <VStack gap={4}>
          <Text variant="h1">Profile & Settings</Text>
          <Text variant="bodySmall" tone="secondary">
            Campus identity, appearance, notifications, and security
          </Text>
        </VStack>

        {__DEV__ ? (
          <DevRoleSwitcher onOpenDesignSystem={() => nav.navigate('DesignSystem')} />
        ) : null}

        <OfflineBanner
          visible={isOffline}
          onRetry={() => void state.refetchAll()}
          testID="profile-settings-offline"
        />

        <ProfileSectionCard
          hasRealSession={state.hasRealSession}
          isDevPreview={state.isDevPreview}
          sessionUser={state.sessionUser}
          backendProfile={state.backendProfile}
          isLoading={state.isProfileLoading}
          isError={state.isProfileError}
          errorMessage={state.profileErrorMessage}
          onRetry={() => void state.refetchAll()}
        />

        <SettingsPreferencesSection
          preferences={state.preferences}
          isPrefsLoading={state.isPrefsLoading}
          isSavingPrefs={state.isSavingPrefs}
          prefsError={state.prefsError}
          prefsSuccess={state.prefsSuccess}
          cacheNotice={state.cacheNotice}
          onTogglePreference={state.togglePreference}
          onClearCache={() => void state.clearLocalCache()}
          onOpenDesignSystem={__DEV__ ? () => nav.navigate('DesignSystem') : undefined}
        />

        <ChangePasswordCard
          currentPassword={state.currentPassword}
          newPassword={state.newPassword}
          confirmPassword={state.confirmPassword}
          errors={state.errors}
          isSubmitting={state.isChangingPassword}
          submitError={state.submitError}
          submitSuccess={state.submitSuccess}
          onChangeCurrent={state.setCurrentPassword}
          onChangeNew={state.setNewPassword}
          onChangeConfirm={state.setConfirmPassword}
          onSubmit={state.submitChangePassword}
        />

        {state.logoutNotice ? (
          <Banner testID="logout-notice-banner" tone="warning" title={state.logoutNotice} />
        ) : null}

        <Button
          testID="profile-sign-out-btn"
          label="Sign Out"
          variant="danger"
          size="lg"
          leftIcon="log-out"
          fullWidth
          loading={state.isLoggingOut}
          disabled={state.isLoggingOut}
          onPress={() => void state.logout()}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
});
