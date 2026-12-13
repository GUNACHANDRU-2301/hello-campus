import { useNavigation } from '@react-navigation/native';
import React, { useEffect } from 'react';
import { Alert, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  EmptyState,
  ErrorState,
  HStack,
  Logo,
  OfflineBanner,
  RefreshControl,
  Tag,
  Text,
  VStack,
  WakingUpBanner,
} from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';
import { CAMPUS_RULES } from '../../config/campusRules';
import { FacultyAttendanceSkeleton } from '../../features/attendance/AttendanceSkeleton';
import { FacultyAttendanceContent } from '../../features/attendance/FacultyAttendanceContent';
import { useFacultyAttendance } from '../../features/attendance/useFacultyAttendance';
import { useTabBarBottomPadding } from '../../navigation/components/FloatingPillTabBar';
import { useTabScrollToTop } from '../../navigation/components/useTabScrollToTop';
import type { AttendanceRepository, FacultyRepository } from '../../repositories/types';
import { useTheme } from '../../theme';

export interface FacultyAttendanceScreenProps {
  readonly attendanceRepository?: AttendanceRepository;
  readonly facultyRepository?: FacultyRepository;
  readonly initialSessionId?: string;
  readonly route?: { readonly params?: { readonly initialSessionId?: string } };
  readonly isOffline?: boolean;
}

/**
 * Screen 6 (Faculty): Fast roll-call with All Present action, 4-state AttendanceStatusToggle,
 * edit window cue from CAMPUS_RULES, and double-tap guarded repository submission.
 */
export function FacultyAttendanceScreen({
  attendanceRepository,
  facultyRepository,
  initialSessionId,
  route,
  isOffline = false,
}: FacultyAttendanceScreenProps) {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const scrollRef = useTabScrollToTop();
  const bottomPadding = useTabBarBottomPadding(spacing[20]);
  const nav = navigation as { navigate: (route: string) => void };

  const {
    sessions,
    activeSessionId,
    selectSession,
    editableUntilIso,
    isSubmitted,
    isEditable,
    isSubstitute,
    isSubstituted,
    substituteFacultyName,
    rows,
    draftStatuses,
    counts,
    hasUnsavedChanges,
    discardUnsavedChanges,
    isSampleActive,
    isLoading,
    isRefetching,
    isError,
    errorMessage,
    isEmpty,
    isSubmitting,
    submitError,
    submitSuccess,
    setStudentStatus,
    markAllPresent,
    submitAttendance,
    refetch,
  } = useFacultyAttendance({
    attendanceRepository,
    facultyRepository,
    initialSessionId: initialSessionId ?? route?.params?.initialSessionId,
  });

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (!hasUnsavedChanges) {
        return;
      }
      event.preventDefault();
      Alert.alert(
        'Unsaved attendance changes',
        'Discard your unsaved attendance marks and leave?',
        [
          { text: 'Keep editing', style: 'cancel' },
          {
            text: 'Discard',
            style: 'destructive',
            onPress: () => {
              discardUnsavedChanges();
              navigation.dispatch(event.data.action);
            },
          },
        ]
      );
    });
    return unsubscribe;
  }, [discardUnsavedChanges, hasUnsavedChanges, navigation]);

  return (
    <SafeAreaView
      testID="faculty-attendance-screen"
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        ref={scrollRef}
        testID="faculty-attendance-scroll"
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
        }
        contentContainerStyle={{
          padding: spacing[16],
          paddingBottom: bottomPadding,
          gap: spacing[16],
        }}
      >
        <HStack justify="space-between">
          <HStack gap={8}>
            <Logo variant="mark" size={28} enforceClearSpace={false} />
            {__DEV__ && isSampleActive ? (
              <Tag
                label="Sample data"
                tone="warning"
                icon="sparkles"
                size="sm"
                testID="sample-data-badge"
              />
            ) : null}
          </HStack>
          <Text variant="caption" tone="accent">
            EDIT WINDOW · {CAMPUS_RULES.attendanceEditWindowHours}H
          </Text>
        </HStack>

        <VStack gap={4}>
          <Text variant="h1">Mark Attendance</Text>
          <Text variant="bodySmall" tone="secondary">
            Fast roll-call with bulk All Present and per-student status toggles
          </Text>
        </VStack>

        {__DEV__ ? (
          <DevRoleSwitcher onOpenDesignSystem={() => nav.navigate('DesignSystem')} />
        ) : null}

        <WakingUpBanner />

        <OfflineBanner
          visible={isOffline}
          onRetry={() => void refetch()}
          testID="faculty-attendance-offline"
        />

        {isLoading ? (
          <FacultyAttendanceSkeleton />
        ) : isError ? (
          <ErrorState
            testID="faculty-attendance-error"
            title="Could not load roll-call"
            message={errorMessage}
            onRetry={() => void refetch()}
          />
        ) : isEmpty ? (
          <EmptyState
            testID="faculty-attendance-empty"
            icon="users"
            title="No roster available"
            message="Select an active teaching session once students are enrolled."
          />
        ) : (
          <FacultyAttendanceContent
            sessions={sessions}
            activeSessionId={activeSessionId}
            onSelectSession={selectSession}
            editableUntilIso={editableUntilIso}
            isSubmitted={isSubmitted}
            isEditable={isEditable}
            isSubstitute={isSubstitute}
            isSubstituted={isSubstituted}
            substituteFacultyName={substituteFacultyName}
            rows={rows}
            draftStatuses={draftStatuses}
            counts={counts}
            hasUnsavedChanges={hasUnsavedChanges}
            isSubmitting={isSubmitting}
            submitError={submitError}
            submitSuccess={submitSuccess}
            onChangeStatus={setStudentStatus}
            onMarkAllPresent={markAllPresent}
            onSubmit={submitAttendance}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
});
