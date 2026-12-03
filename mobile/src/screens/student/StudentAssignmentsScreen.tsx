import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AssignmentCard,
  EmptyState,
  ErrorState,
  HStack,
  Logo,
  OfflineBanner,
  type PickedFileInfo,
  RefreshControl,
  Tag,
  Text,
  VStack,
  WakingUpBanner,
} from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';
import { StudentAssignmentsSkeleton } from '../../features/assignments/AssignmentSkeleton';
import { StudentAssignmentDetailView } from '../../features/assignments/StudentAssignmentDetailView';
import {
  type AssignmentFilterMode,
  useStudentAssignments,
} from '../../features/assignments/useStudentAssignments';
import { formatDueCountdown } from '../../features/shared/dateFormat';
import { FilterChipsBar } from '../../features/shared/FilterChipsBar';
import { useTabBarBottomPadding } from '../../navigation/components/FloatingPillTabBar';
import { useTabScrollToTop } from '../../navigation/components/useTabScrollToTop';
import type { AssignmentRepository } from '../../repositories/types';
import { useTheme } from '../../theme';

export interface StudentAssignmentsScreenProps {
  readonly repository?: AssignmentRepository;
  readonly onPickFile?: () => Promise<PickedFileInfo | null>;
  readonly isOffline?: boolean;
}

const FILTER_OPTIONS = [
  { label: 'All', value: 'all' as const },
  { label: 'Pending', value: 'pending' as const },
  { label: 'Submitted', value: 'submitted' as const },
  { label: 'Overdue', value: 'overdue' as const },
];

/**
 * Screen 7 (Student): Filtered assignments list, detail view with due countdown,
 * FilePicker submission, comment thread, and release-excluded __DEV__ sample fixtures.
 */
export function StudentAssignmentsScreen({
  repository,
  onPickFile,
  isOffline = false,
}: StudentAssignmentsScreenProps) {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const scrollRef = useTabScrollToTop();
  const bottomPadding = useTabBarBottomPadding(spacing[20]);
  const nav = navigation as { navigate: (route: string) => void };

  const state = useStudentAssignments({ repository, onPickFile });

  return (
    <SafeAreaView
      testID="student-assignments-screen"
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        ref={scrollRef}
        testID="student-assignments-scroll"
        refreshControl={
          <RefreshControl refreshing={state.isRefetching} onRefresh={() => void state.refetch()} />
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
            {__DEV__ && state.isSampleActive ? (
              <Tag
                label="Sample data"
                tone="warning"
                icon="sparkles"
                size="sm"
                testID="sample-data-badge"
              />
            ) : null}
          </HStack>
          {!state.isLoading && !state.isError ? (
            <Text variant="caption" tone="accent">
              TASKS · {state.assignments.length} TOTAL
            </Text>
          ) : null}
        </HStack>

        <VStack gap={4}>
          <Text variant="h1">Assignments</Text>
          <Text variant="bodySmall" tone="secondary">
            Deadlines, submission uploads, and assignment comment threads
          </Text>
        </VStack>

        {__DEV__ ? (
          <DevRoleSwitcher onOpenDesignSystem={() => nav.navigate('DesignSystem')} />
        ) : null}

        <WakingUpBanner />

        <OfflineBanner
          visible={isOffline}
          onRetry={() => void state.refetch()}
          testID="student-assignments-offline"
        />

        {state.selectedAssignment ? (
          <StudentAssignmentDetailView
            assignment={state.selectedAssignment}
            pickedFile={state.pickedFile}
            isSubmitting={state.isSubmitting}
            submitError={state.submitError}
            submitSuccess={state.submitSuccess}
            comments={state.comments}
            isCommentsLoading={state.isCommentsLoading}
            isPostingComment={state.isPostingComment}
            commentError={state.commentError}
            commentSuccess={state.commentSuccess}
            onBack={state.closeDetail}
            onPickFile={() => void state.pickFile()}
            onClearFile={state.clearFile}
            onSubmit={state.submitAssignment}
            onPostComment={state.postComment}
          />
        ) : (
          <>
            <FilterChipsBar<AssignmentFilterMode>
              testID="student-assignments-filter"
              options={FILTER_OPTIONS}
              value={state.filter}
              onChange={state.setFilter}
            />

            {state.isLoading ? (
              <StudentAssignmentsSkeleton />
            ) : state.isError ? (
              <ErrorState
                testID="student-assignments-error"
                title="Could not load assignments"
                message={state.errorMessage}
                onRetry={() => void state.refetch()}
              />
            ) : state.isEmpty ? (
              <EmptyState
                testID="student-assignments-empty"
                icon="clipboard-list"
                title="No assignments assigned"
                message="Course assignments and deadlines will appear here once posted."
              />
            ) : state.filteredAssignments.length === 0 ? (
              <EmptyState
                testID="student-assignments-filter-empty"
                icon="clipboard-list"
                title={`No ${state.filter} assignments`}
                message="Switch filters to inspect other course tasks."
              />
            ) : (
              <VStack gap={12} testID="student-assignments-list">
                {state.filteredAssignments.map((item) => (
                  <AssignmentCard
                    key={item.id}
                    testID={`assignment-card-${item.id}`}
                    item={item}
                    dueLabel={formatDueCountdown(item.dueAtIso)}
                    onPress={() => state.openAssignment(item.id)}
                  />
                ))}
              </VStack>
            )}
          </>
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
