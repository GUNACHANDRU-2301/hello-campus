import React from 'react';

import { Banner, Button, HStack, IconButton, ListItem, Text, VStack } from '../../components';
import type { PickedAnnouncementAttachment } from '../../repositories/types';
import { MAX_MOBILE_ANNOUNCEMENT_ATTACHMENTS } from './useAnnouncementAttachmentsState';

export function CreateAnnouncementAttachmentsField({
  attachments,
  attachmentError,
  disabled,
  onPickAttachment,
  onRemoveAttachment,
}: {
  readonly attachments: readonly PickedAnnouncementAttachment[];
  readonly attachmentError: string | null;
  readonly disabled: boolean;
  readonly onPickAttachment: () => void;
  readonly onRemoveAttachment: (index: number) => void;
}) {
  return (
    <VStack gap={8}>
      <HStack justify="space-between">
        <Text variant="label">
          Attachments ({attachments.length}/{MAX_MOBILE_ANNOUNCEMENT_ATTACHMENTS})
        </Text>
        <Text variant="caption" tone="secondary">
          PDF/DOCX/XLSX/PPTX/IMG · max 10 MB
        </Text>
      </HStack>

      <Button
        testID="create-announcement-add-attachment-btn"
        variant="secondary"
        size="md"
        label={`Attach file (${attachments.length}/${MAX_MOBILE_ANNOUNCEMENT_ATTACHMENTS})`}
        leftIcon="upload"
        disabled={disabled || attachments.length >= MAX_MOBILE_ANNOUNCEMENT_ATTACHMENTS}
        onPress={onPickAttachment}
      />

      {attachmentError ? (
        <Banner testID="create-announcement-attachment-error" tone="danger" title={attachmentError} />
      ) : null}

      {attachments.map((file, idx) => (
        <ListItem
          key={`${file.name}-${idx}`}
          testID={`draft-attachment-row-${idx}`}
          title={file.name}
          subtitle={file.sizeLabel}
          leadingIcon="file-text"
          trailing={
            <IconButton
              testID={`draft-attachment-remove-${idx}`}
              icon="trash-2"
              variant="surface"
              accessibilityLabel={`Remove attachment ${idx + 1}`}
              onPress={() => onRemoveAttachment(idx)}
              disabled={disabled}
            />
          }
        />
      ))}
    </VStack>
  );
}
