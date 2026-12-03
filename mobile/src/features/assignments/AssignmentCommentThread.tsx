import React, { useState } from 'react';

import {
  Banner,
  Button,
  Card,
  HStack,
  SectionHeader,
  SegmentedControl,
  Tag,
  Text,
  TextInput,
  VStack,
} from '../../components';
import type { AssignmentCommentItem, AssignmentCommentVisibility } from '../../repositories/types';
import { formatShortMonthDay } from '../shared/dateFormat';

export interface AssignmentCommentThreadProps {
  readonly comments: readonly AssignmentCommentItem[];
  readonly isLoading?: boolean;
  readonly isPosting?: boolean;
  readonly postError?: string | null;
  readonly postSuccess?: string | null;
  readonly onPostComment: (input: {
    readonly body: string;
    readonly visibility?: AssignmentCommentVisibility;
  }) => Promise<boolean> | boolean;
}

const VISIBILITY_OPTIONS = [
  { label: 'Private', value: 'private' as const },
  { label: 'Class-wide', value: 'classWide' as const },
];

/**
 * Assignment comment thread supporting both private 1:1 and class-wide visibility
 * without assuming which policy the backend enforces.
 */
export function AssignmentCommentThread({
  comments,
  isLoading = false,
  isPosting = false,
  postError,
  postSuccess,
  onPostComment,
}: AssignmentCommentThreadProps) {
  const [draftBody, setDraftBody] = useState('');
  const [visibility, setVisibility] = useState<AssignmentCommentVisibility>('private');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async () => {
    const trimmed = draftBody.trim();
    if (!trimmed) {
      setValidationError('Enter a comment before posting.');
      return;
    }
    setValidationError(null);
    const ok = await onPostComment({ body: trimmed, visibility });
    if (ok) {
      setDraftBody('');
    }
  };

  return (
    <VStack gap={12} testID="assignment-comment-thread">
      <SectionHeader
        title="Comments"
        subtitle="Visibility (private vs class-wide) is enforced by backend policy"
      />

      {isLoading ? (
        <Text variant="caption" tone="secondary">
          Loading comments...
        </Text>
      ) : comments.length > 0 ? (
        <VStack gap={8}>
          {comments.map((comment) => {
            const visLabel =
              comment.visibility === 'classWide'
                ? 'Class-wide'
                : comment.visibility === 'private'
                  ? 'Private'
                  : 'Thread';
            const visIcon = comment.visibility === 'classWide' ? 'users' : 'user';
            return (
              <Card key={comment.id} testID={`assignment-comment-${comment.id}`} padding={12}>
                <VStack gap={8}>
                  <HStack justify="space-between" gap={8}>
                    <HStack gap={8}>
                      <Text variant="label">{comment.authorName}</Text>
                      <Tag
                        label={comment.authorRole === 'faculty' ? 'Faculty' : 'Student'}
                        tone={comment.authorRole === 'faculty' ? 'lime' : 'neutral'}
                        size="sm"
                      />
                    </HStack>
                    <Tag label={visLabel} tone="info" icon={visIcon} size="sm" />
                  </HStack>
                  <Text variant="bodySmall">{comment.body}</Text>
                  <Text variant="caption" tone="secondary">
                    {formatShortMonthDay(comment.createdAtIso, 'Recent')}
                  </Text>
                </VStack>
              </Card>
            );
          })}
        </VStack>
      ) : (
        <Text variant="bodySmall" tone="secondary" testID="assignment-comments-empty">
          No comments yet. Ask a question or leave a note below.
        </Text>
      )}

      <Card variant="outlined" padding={12}>
        <VStack gap={12}>
          <SegmentedControl<AssignmentCommentVisibility>
            testID="comment-visibility-toggle"
            options={VISIBILITY_OPTIONS}
            value={visibility}
            onChange={setVisibility}
          />

          <TextInput
            testID="assignment-comment-input"
            label="Add comment"
            placeholder="Write a note for this assignment..."
            value={draftBody}
            onChangeText={(val) => {
              setDraftBody(val);
              if (validationError) setValidationError(null);
            }}
            error={validationError ?? undefined}
            multiline
          />

          {postError ? (
            <Banner
              testID="comment-post-error"
              tone="danger"
              title="Could not post comment"
              message={postError}
            />
          ) : null}

          {postSuccess ? (
            <Banner
              testID="comment-post-success"
              tone="success"
              title="Comment posted"
              message={postSuccess}
            />
          ) : null}

          <Button
            testID="post-comment-btn"
            variant="secondary"
            label="Post Comment"
            loading={isPosting}
            disabled={isPosting}
            onPress={() => void handleSubmit()}
          />
        </VStack>
      </Card>
    </VStack>
  );
}
