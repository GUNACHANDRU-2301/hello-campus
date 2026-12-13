import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  EmptyState,
  ErrorState,
  HStack,
  Logo,
  OfflineBanner,
  type PickedFileInfo,
  RefreshControl,
  SegmentedControl,
  Tag,
  Text,
  VStack,
  WakingUpBanner,
} from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';
import { FacultyAssignmentsSkeleton } from '../../features/assignments/AssignmentSkeleton';
import { FacultyAssignmentForm } from '../../features/assignments/FacultyAssignmentForm';
import { FacultySubmissionsList } from '../../features/assignments/FacultySubmissionsList';
import {
  type FacultyAssignmentTabMode,
  useFacultyAssignments,
} from '../../features/assignments/useFacultyAssignments';
import { useTabBarBottomPadding } from '../../navigation/components/FloatingPillTabBar';
import { useTabScrollToTop } from '../../navigation/components/useTabScrollToTop';
import type { AssignmentRepository, FacultyRepository } from '../../repositories/types';
import { useTheme } from '../../theme';

export interface FacultyAssignmentsScreenProps {
  readonly assignmentRepository?: AssignmentRepository;
  readonly facultyRepository?: FacultyRepository;
  readonly onPickFile?: () => Promise<PickedFileInfo | null>;
  readonly isOffline?: boolean;
  readonly route?: { readonly params?: { readonly initialMode?: FacultyAssignmentTabMode } };
}

const TAB_OPTIONS = [
  { label: 'Submissions', value: 'submissions' as const },
  { label: 'Create', value: 'create' as const },
];

/**
 * Screen 7 (Faculty): Create assignment form (title, description, class, due date, attachment),
 * submissions review shell, and comment thread via AssignmentRepository.
 */
export function FacultyAssignmentsScreen({
  assignmentRepository,
  facultyRepository,
  onPickFile,
  isOffline = false,
  route,
}: FacultyAssignmentsScreenProps) {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const scrollRef = useTabScrollToTop();
  const bottomPadding = useTabBarBottomPadding(spacing[20]);
  const nav = navigation as { navigate: (route: string) => void };

  const state = useFacultyAssignments({
    assignmentRepository,
    facultyRepository,
    onPickFile,
    initialMode: route?.params?.initialMode,
  });

  return (
    <SafeAreaView
      testID="faculty-assignments-screen"
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        ref={scrollRef}
        testID="faculty-assignments-scroll"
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
          <Text variant="caption" tone="accent">
            FACULTY · ASSIGNMENTS
          </Text>
        </HStack>

        <VStack gap={4}>
          <Text variant="h1">Assignments</Text>
          <Text variant="bodySmall" tone="secondary">
            Publish coursework briefs and review student submissions
          </Text>
        </VStack>

        {__DEV__ ? (
          <DevRoleSwitcher onOpenDesignSystem={() => nav.navigate('DesignSystem')} />
        ) : null}

        <WakingUpBanner />

        <OfflineBanner
          visible={isOffline}
          onRetry={() => void state.refetch()}
          testID="faculty-assignments-offline"
        />

        <SegmentedControl<FacultyAssignmentTabMode>
          testID="faculty-assignments-tab"
          options={TAB_OPTIONS}
          value={state.tabMode}
          onChange={state.setTabMode}
        />

        {state.tabMode === 'create' ? (
          <FacultyAssignmentForm
            classOptions={state.classOptions}
            title={state.title}
            description={state.description}
            classOrCourseCode={state.classOrCourseCode}
            dueDate={state.dueDate}
            attachment={state.attachment}
            errors={state.formErrors}
            isSubmitting={state.isCreating}
            createError={state.createError}
            createSuccess={state.createSuccess}
            onChangeTitle={state.setTitle}
            onChangeDescription={state.setDescription}
            onChangeClass={state.setClassOrCourseCode}
            onChangeDueDate={state.setDueDate}
            onPickAttachment={() => void state.pickAttachment()}
            onClearAttachment={state.clearAttachment}
            onSubmit={state.submitCreate}
          />
        ) : state.isLoading ? (
          <FacultyAssignmentsSkeleton />
        ) : state.isError ? (
          <ErrorState
            testID="faculty-assignments-error"
            title="Could not load assignments"
            message={state.errorMessage}
            onRetry={() => void state.refetch()}
          />
        ) : state.isEmpty ? (
          <EmptyState
            testID="faculty-assignments-empty"
            icon="clipboard-list"
            title="No assignments published"
            message="Switch to Create to publish your first task for a class."
          />
        ) : (
          <FacultySubmissionsList
            assignments={state.assignments}
            activeAssignmentId={state.activeAssignmentId}
            onSelectAssignment={state.selectAssignment}
            submissions={state.submissions}
            isLoadingSubmissions={state.isSubmissionsLoading}
            comments={state.comments}
            isCommentsLoading={state.isCommentsLoading}
            isPostingComment={state.isPostingComment}
            commentError={state.commentError}
            commentSuccess={state.commentSuccess}
            onPostComment={state.postComment}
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
