import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet } from 'react-native';

import {
  AnimatedEntrance,
  Avatar,
  Card,
  Divider,
  HStack,
  ListItem,
  Tag,
  Text,
  VStack,
} from '../../components';
import { FeatureShellView } from '../../features/shared/FeatureShellView';
import type { AppStackParamList } from '../../navigation/types';
import { useSessionStore } from '../../store/sessionStore';
import { useTheme } from '../../theme';

/**
 * Shared More tab screen featuring a session-safe profile header card,
 * tinted row icon containers, and consistent card spacing.
 */
export function MoreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { theme } = useTheme();
  const { colors } = theme;
  const session = useSessionStore((s) => s.session);
  const isDevPreview = useSessionStore((s) => s.isDevPreview);

  const hasRealSession = Boolean(session && !isDevPreview);
  const displayName = hasRealSession && session ? session.user.fullName : 'Campus Member';
  const subtitle =
    hasRealSession && session
      ? `${session.user.department} · ${session.user.email}`
      : 'Sign in to sync your campus profile';
  const roleLabel = session?.user.role.toUpperCase();

  return (
    <FeatureShellView
      testID="more-screen"
      title="More"
      subtitle="Materials, announcements, profile, and app preferences"
      badgeText={roleLabel}
      onOpenDesignSystem={__DEV__ ? () => navigation.navigate('DesignSystem') : undefined}
    >
      <AnimatedEntrance index={0}>
        <Card testID="more-profile-header" variant="elevated" padding={16}>
          <HStack gap={12} justify="space-between">
            <HStack gap={12} style={styles.flex}>
              <Avatar
                name={displayName}
                uri={hasRealSession ? session?.user.avatarUrl : undefined}
                size="lg"
                tone="lime"
              />
              <VStack gap={4} style={styles.flex}>
                <Text variant="h3" numberOfLines={1} testID="more-profile-name">
                  {displayName}
                </Text>
                <Text variant="bodySmall" tone="secondary" numberOfLines={1}>
                  {subtitle}
                </Text>
              </VStack>
            </HStack>
            <Tag label={roleLabel ?? 'GUEST'} tone="neutral" size="sm" />
          </HStack>
        </Card>
      </AnimatedEntrance>

      <AnimatedEntrance index={1}>
        <Card variant="elevated" padding={12}>
          <ListItem
            leadingIcon="calendar"
            leadingBgColor={colors.accentSubtle}
            leadingIconColor={colors.accentText}
            title="Campus Events"
            subtitle="Today's highlights, upcoming schedule, and details"
            showChevron
            onPress={() => navigation.navigate('Events')}
            testID="more-events-item"
          />
          <Divider />
          <ListItem
            leadingIcon="folder-open"
            leadingBgColor={colors.semantic.info.bg}
            leadingIconColor={colors.semantic.info.fg}
            title="Materials"
            subtitle="Lecture notes, slides, and files by subject"
            showChevron
            onPress={() => navigation.navigate('Materials')}
          />
          <Divider />
          <ListItem
            leadingIcon="megaphone"
            leadingBgColor={colors.semantic.warning.bg}
            leadingIconColor={colors.semantic.warning.fg}
            title="Announcements & Alerts"
            subtitle="Campus updates and unread notifications"
            showChevron
            onPress={() => navigation.navigate('Announcements')}
          />
          <Divider />
          <ListItem
            leadingIcon="settings"
            leadingBgColor={colors.semantic.success.bg}
            leadingIconColor={colors.semantic.success.fg}
            title="Profile & Settings"
            subtitle="Theme mode, account info, and sign out"
            showChevron
            onPress={() => navigation.navigate('ProfileSettings')}
          />
          {__DEV__ ? (
            <>
              <Divider />
              <ListItem
                leadingIcon="sparkles"
                leadingBgColor={colors.accentSubtle}
                leadingIconColor={colors.accentText}
                title="Design System (Dev)"
                subtitle="Component library & light/dark reference"
                showChevron
                onPress={() => navigation.navigate('DesignSystem')}
              />
            </>
          ) : null}
        </Card>
      </AnimatedEntrance>
    </FeatureShellView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
});
