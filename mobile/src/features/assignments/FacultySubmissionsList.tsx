import React from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { Card, EmptyState, HStack, Icon, SectionHeader, Tag, Text, VStack } from '../../components';
import type {
  AssignmentCommentItem,
  AssignmentCommentVisibility,
  AssignmentItem,
  FacultySubmissionItem,
} from '../../repositories/types';
import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { formatShortMonthDay } from '../shared/dateFormat';
import { AssignmentCommentThread } from './AssignmentCommentThread';

export interface FacultySubmissionsListProps {
  readonly assignments: readonly AssignmentItem[];
  readonly activeAssignmentId: string;
  readonly onSelectAssignment: (assignmentId: string) => void;
  readonly submissions: readonly FacultySubmissionItem[];
  readonly isLoadingSubmissions: boolean;
  readonly comments: readonly AssignmentCommentItem[];
  readonly isCommentsLoading: boolean;
  readonly isPostingComment: boolean;
  readonly commentError: string | null;
  readonly commentSuccess: string | null;
  readonly onPostComment: (input: {
    readonly body: string;
    readonly visibility?: AssignmentCommentVisibility;
  }) => Promise<boolean>;
}

const SUBMISSION_STATUS_META: Record<
  FacultySubmissionItem['status'],
  {
    label: string;
    tone: 'success' | 'info' | 'warning' | 'danger';
    icon: 'sparkles' | 'check-circle-2' | 'clock-3' | 'alert-circle';
  }
> = {
  graded: { label: 'Graded', tone: 'success', icon: 'sparkles' },
  submitted: { label: 'Submitted', tone: 'info', icon: 'check-circle-2' },
  pending: { label: 'Pending', tone: 'warning', icon: 'clock-3' },
  overdue: { label: 'Overdue', tone: 'danger', icon: 'alert-circle' },
};

/** Faculty review shell: assignment selector, student submission statuses, and comments. */
export function FacultySubmissionsList({
  assignments,
  activeAssignmentId,
  onSelectAssignment,
  submissions,
  isLoadingSubmissions,
  comments,
  isCommentsLoading,
  isPostingComment,
  commentError,
  commentSuccess,
  onPostComment,
}: FacultySubmissionsListProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  if (assignments.length === 0) {
    return (
      <EmptyState
        testID="faculty-submissions-empty"
        icon="clipboard-list"
        title="No assignments yet"
        message="Create your first assignment in the Create tab to review submissions."
      />
    );
  }

  return (
    <VStack gap={16} testID="faculty-submissions-view">
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <HStack gap={8}>
          {assignments.map((item) => {
            const selected = item.id === activeAssignmentId;
            return (
              <Pressable
                key={item.id}
                testID={`faculty-assignment-pill-${item.id}`}
                onPress={() => onSelectAssignment(item.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={`${item.courseCode} ${item.title}`}
                style={[
                  styles.pill,
                  {
                    minHeight: MIN_TOUCH_TARGET_DP,
                    borderRadius: radii.lg,
                    paddingHorizontal: spacing[16],
                    paddingVertical: spacing[8],
                    backgroundColor: selected ? colors.accent : colors.surface,
                    borderColor: selected ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text variant="label" color={selected ? colors.onAccent : colors.textPrimary}>
                  {item.courseCode}
                </Text>
                <Text
                  variant="caption"
                  color={selected ? colors.onAccent : colors.textSecondary}
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
              </Pressable>
            );
          })}
        </HStack>
      </ScrollView>

      <SectionHeader
        title="Student Submissions"
        subtitle={`${submissions.length} student record(s)`}
      />

      {isLoadingSubmissions ? (
        <Text variant="bodySmall" tone="secondary">
          Loading submissions...
        </Text>
      ) : submissions.length > 0 ? (
        <VStack gap={8}>
          {submissions.map((sub) => {
            const meta = SUBMISSION_STATUS_META[sub.status];
            return (
              <Card
                key={sub.submissionId}
                testID={`submission-row-${sub.submissionId}`}
                padding={12}
              >
                <VStack gap={8}>
                  <HStack justify="space-between" gap={8}>
                    <VStack gap={4} style={styles.flex}>
                      <Text variant="title">{sub.studentName}</Text>
                      <Text variant="caption" tone="secondary">
                        {sub.rollNumber}
                        {sub.submittedAtIso
                          ? ` · Submitted ${formatShortMonthDay(sub.submittedAtIso)}`
                          : ''}
                      </Text>
                    </VStack>
                    <Tag label={meta.label} tone={meta.tone} icon={meta.icon} size="sm" />
                  </HStack>

                  {sub.attachmentName ? (
                    <HStack gap={8}>
                      <Icon name="file-text" size="xs" tone="accent" />
                      <Text variant="caption" tone="accent">
                        {sub.attachmentName}
                      </Text>
                    </HStack>
                  ) : null}

                  {sub.scoreLabel ? (
                    <Text variant="label" tone="success">
                      Score: {sub.scoreLabel}
                    </Text>
                  ) : null}
                </VStack>
              </Card>
            );
          })}
        </VStack>
      ) : (
        <EmptyState
          testID="faculty-submissions-list-empty"
          icon="users"
          title="No submissions yet"
          message="Student uploads for this task will appear here once submitted."
        />
      )}

      <AssignmentCommentThread
        comments={comments}
        isLoading={isCommentsLoading}
        isPosting={isPostingComment}
        postError={commentError}
        postSuccess={commentSuccess}
        onPostComment={onPostComment}
      />
    </VStack>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  pill: {
    borderWidth: 1,
    justifyContent: 'center',
    maxWidth: 190,
  },
});
