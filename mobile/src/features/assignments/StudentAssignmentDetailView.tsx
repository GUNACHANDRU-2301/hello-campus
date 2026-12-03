import React from 'react';

import {
  Banner,
  Button,
  Card,
  FilePicker,
  HStack,
  Icon,
  type PickedFileInfo,
  SectionHeader,
  Tag,
  Text,
  VStack,
} from '../../components';
import type {
  AssignmentCommentItem,
  AssignmentCommentVisibility,
  AssignmentItem,
} from '../../repositories/types';
import { formatDueCountdown, formatShortMonthDay } from '../shared/dateFormat';
import { AssignmentCommentThread } from './AssignmentCommentThread';

export interface StudentAssignmentDetailViewProps {
  readonly assignment: AssignmentItem;
  readonly pickedFile: PickedFileInfo | null;
  readonly isSubmitting: boolean;
  readonly submitError: string | null;
  readonly submitSuccess: string | null;
  readonly comments: readonly AssignmentCommentItem[];
  readonly isCommentsLoading: boolean;
  readonly isPostingComment: boolean;
  readonly commentError: string | null;
  readonly commentSuccess: string | null;
  readonly onBack: () => void;
  readonly onPickFile: () => void;
  readonly onClearFile: () => void;
  readonly onSubmit: () => void;
  readonly onPostComment: (input: {
    readonly body: string;
    readonly visibility?: AssignmentCommentVisibility;
  }) => Promise<boolean>;
}

const STATUS_BADGE: Record<
  AssignmentItem['status'],
  {
    label: string;
    tone: 'warning' | 'info' | 'success' | 'danger';
    icon: 'clock-3' | 'check-circle-2' | 'sparkles' | 'alert-circle';
  }
> = {
  pending: { label: 'Pending', tone: 'warning', icon: 'clock-3' },
  submitted: { label: 'Submitted', tone: 'info', icon: 'check-circle-2' },
  graded: { label: 'Graded', tone: 'success', icon: 'sparkles' },
  overdue: { label: 'Overdue', tone: 'danger', icon: 'alert-circle' },
};

/** Assignment detail screen with due countdown, FilePicker submission, and comments. */
export function StudentAssignmentDetailView({
  assignment,
  pickedFile,
  isSubmitting,
  submitError,
  submitSuccess,
  comments,
  isCommentsLoading,
  isPostingComment,
  commentError,
  commentSuccess,
  onBack,
  onPickFile,
  onClearFile,
  onSubmit,
  onPostComment,
}: StudentAssignmentDetailViewProps) {
  const statusMeta = STATUS_BADGE[assignment.status];
  const countdown = formatDueCountdown(assignment.dueAtIso);
  const dueDateLabel = formatShortMonthDay(assignment.dueAtIso);

  return (
    <VStack gap={16} testID="student-assignment-detail">
      <HStack justify="space-between">
        <Button
          testID="assignment-detail-back-btn"
          variant="ghost"
          size="sm"
          label="All assignments"
          leftIcon="chevron-left"
          onPress={onBack}
        />
        <Tag label={statusMeta.label} tone={statusMeta.tone} icon={statusMeta.icon} size="sm" />
      </HStack>

      <Card variant="elevated" padding={16}>
        <VStack gap={12}>
          <HStack justify="space-between" gap={8}>
            <Tag label={assignment.courseCode} tone="neutral" size="sm" />
            <Text
              variant="caption"
              tone={assignment.status === 'overdue' ? 'danger' : 'secondary'}
              testID="assignment-due-countdown"
            >
              {countdown} · {dueDateLabel}
            </Text>
          </HStack>

          <Text variant="h3">{assignment.title}</Text>
          <Text variant="bodySmall" tone="secondary">
            {assignment.description}
          </Text>

          {assignment.attachment ? (
            <HStack gap={8}>
              <Icon name="file-text" size="xs" tone="accent" />
              <Text variant="caption" tone="accent">
                Brief attachment: {assignment.attachment.name} ({assignment.attachment.sizeLabel})
              </Text>
            </HStack>
          ) : null}

          {assignment.submittedAttachment ? (
            <HStack gap={8} testID="submitted-file-info">
              <Icon name="check-circle-2" size="xs" tone="success" />
              <Text variant="caption" tone="secondary">
                Submitted: {assignment.submittedAttachment.name} (
                {assignment.submittedAttachment.sizeLabel})
              </Text>
            </HStack>
          ) : null}

          {assignment.scoreLabel ? (
            <Tag label={`Score: ${assignment.scoreLabel}`} tone="success" size="sm" />
          ) : null}
        </VStack>
      </Card>

      <VStack gap={12}>
        <SectionHeader title="Your Submission" />
        <FilePicker
          testID="student-assignment-file-picker"
          label="Attach submission file"
          placeholder="Tap to attach PDF, DOC, or archive"
          selectedFile={pickedFile}
          onPick={onPickFile}
          onClear={onClearFile}
          disabled={isSubmitting}
        />

        {submitError ? (
          <Banner
            testID="assignment-submit-error"
            tone="danger"
            title="Could not submit assignment"
            message={submitError}
          />
        ) : null}

        {submitSuccess ? (
          <Banner
            testID="assignment-submit-success"
            tone="success"
            title="Submitted"
            message={submitSuccess}
          />
        ) : null}

        <Button
          testID="submit-assignment-btn"
          variant="primary"
          label={assignment.status === 'submitted' ? 'Resubmit Assignment' : 'Submit Assignment'}
          loading={isSubmitting}
          disabled={isSubmitting}
          onPress={onSubmit}
        />
      </VStack>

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
