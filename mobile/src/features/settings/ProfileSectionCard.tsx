import React from 'react';
import { StyleSheet } from 'react-native';

import {
  Avatar,
  Banner,
  Card,
  Divider,
  HStack,
  SkeletonCard,
  Tag,
  Text,
  VStack,
} from '../../components';
import type { ReadOnlyProfileDetails, UserProfile } from '../../repositories/types';

export interface ProfileSectionCardProps {
  readonly hasRealSession: boolean;
  readonly isDevPreview: boolean;
  readonly sessionUser: UserProfile | null;
  readonly backendProfile: ReadOnlyProfileDetails | null;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly errorMessage: string;
  readonly onRetry: () => void;
}

function DetailRow({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <HStack justify="space-between" gap={12}>
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
      <Text variant="bodySmall" align="right" style={styles.valueText} numberOfLines={1}>
        {value}
      </Text>
    </HStack>
  );
}

/** Read-only identity section populated exclusively from the real authenticated session & backend. */
export function ProfileSectionCard({
  hasRealSession,
  isDevPreview,
  sessionUser,
  backendProfile,
  isLoading,
  isError,
  errorMessage,
  onRetry,
}: ProfileSectionCardProps) {
  const source = backendProfile ?? (hasRealSession ? sessionUser : null);
  const displayName = source ? source.fullName : 'Campus Member';
  const roleLabel = source ? source.role.toUpperCase() : isDevPreview ? 'DEV PREVIEW' : 'GUEST';
  const department = source ? source.department : 'Not signed in';
  const classOrSection = source?.classOrSection ?? '—';
  const email = source ? source.email : 'Sign in to load account profile';

  return (
    <VStack gap={12} testID="profile-section-card">
      {isLoading ? (
        <SkeletonCard testID="profile-section-skeleton" />
      ) : (
        <Card variant="elevated" padding={16}>
          <VStack gap={16}>
            <HStack gap={12} justify="space-between">
              <HStack gap={12} style={styles.flex}>
                <Avatar
                  testID="profile-avatar"
                  name={displayName}
                  uri={hasRealSession ? sessionUser?.avatarUrl : undefined}
                  size="lg"
                  tone="lime"
                />
                <VStack gap={4} style={styles.flex}>
                  <Text variant="h3" testID="profile-display-name" numberOfLines={1}>
                    {displayName}
                  </Text>
                  <Text variant="bodySmall" tone="secondary" numberOfLines={1}>
                    {email}
                  </Text>
                </VStack>
              </HStack>
              <Tag label={roleLabel} tone={source ? 'lime' : 'neutral'} size="sm" />
            </HStack>

            <Divider />

            <VStack gap={8} testID="profile-readonly-fields">
              <DetailRow label="Role" value={roleLabel} />
              <DetailRow label="Department" value={department} />
              <DetailRow label="Class / Section" value={classOrSection} />
              {backendProfile?.rollOrStaffId || sessionUser?.rollOrStaffId ? (
                <DetailRow
                  label="Campus ID"
                  value={backendProfile?.rollOrStaffId ?? sessionUser?.rollOrStaffId ?? '—'}
                />
              ) : null}
              <Text variant="caption" tone="disabled">
                Identity details are read-only and managed by campus administration.
              </Text>
            </VStack>
          </VStack>
        </Card>
      )}

      {isError ? (
        <Banner
          testID="profile-backend-error"
          tone="warning"
          title="Profile sync unavailable"
          message={errorMessage}
          actionLabel="Retry"
          onActionPress={onRetry}
        />
      ) : null}
    </VStack>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  valueText: {
    flexShrink: 1,
  },
});
