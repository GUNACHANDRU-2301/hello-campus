import React, { useState } from 'react';

import {
  Banner,
  Button,
  Card,
  HStack,
  Modal,
  Select,
  type SelectOption,
  Text,
  TextInput,
  VStack,
} from '../../components';
import type {
  AnnouncementItemModel,
  AnnouncementPriority,
  UpdateAnnouncementInput,
} from '../../repositories/types';
import { validateOptionalHttpsUrl } from '../../utils/urlValidator';

export interface AnnouncementEditCardProps {
  readonly announcement: AnnouncementItemModel;
  readonly isSaving: boolean;
  readonly editError: string | null;
  readonly onCancel: () => void;
  readonly onSave: (input: UpdateAnnouncementInput) => Promise<boolean>;
}

const EDIT_PRIORITY_OPTIONS: readonly SelectOption<AnnouncementPriority>[] = [
  { label: 'Normal', value: 'normal' },
  { label: 'Important', value: 'important' },
  { label: 'Urgent', value: 'urgent' },
];

/** Inline edit card preserving user draft values on network/server failure. */
export function AnnouncementEditCard({
  announcement,
  isSaving,
  editError,
  onCancel,
  onSave,
}: AnnouncementEditCardProps) {
  const [title, setTitle] = useState(announcement.title);
  const [body, setBody] = useState(announcement.body);
  const [priority, setPriority] = useState<AnnouncementPriority>(announcement.priority);
  const [venue, setVenue] = useState(announcement.venue ?? '');
  const [registrationUrl, setRegistrationUrl] = useState(announcement.registrationUrl ?? '');
  const [errors, setErrors] = useState<{ title?: string; body?: string; url?: string }>({});

  const handleSave = async () => {
    const nextErrors: { title?: string; body?: string; url?: string } = {};
    if (title.trim().length < 3) nextErrors.title = 'Enter at least 3 characters.';
    if (body.trim().length < 5) nextErrors.body = 'Enter at least 5 characters.';
    const urlErr = validateOptionalHttpsUrl(registrationUrl);
    if (urlErr) nextErrors.url = urlErr;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const ok = await onSave({
      title: title.trim(),
      body: body.trim(),
      priority,
      venue: venue.trim() || null,
      registrationUrl: registrationUrl.trim() || null,
    });
    if (ok) onCancel();
  };

  return (
    <Card variant="elevated" padding={16} testID="announcement-edit-form">
      <VStack gap={12}>
        <Text variant="h3">Edit Announcement</Text>
        <TextInput
          testID="edit-announcement-title-input"
          label="Title"
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            if (errors.title) setErrors((p) => ({ ...p, title: undefined }));
          }}
          error={errors.title}
          editable={!isSaving}
        />
        <TextInput
          testID="edit-announcement-body-input"
          label="Message"
          value={body}
          onChangeText={(v) => {
            setBody(v);
            if (errors.body) setErrors((p) => ({ ...p, body: undefined }));
          }}
          error={errors.body}
          multiline
          editable={!isSaving}
        />
        <Select<AnnouncementPriority>
          testID="edit-announcement-priority-select"
          label="Priority"
          value={priority}
          options={EDIT_PRIORITY_OPTIONS}
          onChange={setPriority}
          disabled={isSaving}
        />
        <TextInput
          testID="edit-announcement-venue-input"
          label="Venue (optional)"
          value={venue}
          onChangeText={setVenue}
          editable={!isSaving}
        />
        <TextInput
          testID="edit-announcement-register-url-input"
          label="Registration link (optional, https:// only)"
          value={registrationUrl}
          onChangeText={(v) => {
            setRegistrationUrl(v);
            if (errors.url) setErrors((p) => ({ ...p, url: undefined }));
          }}
          autoCapitalize="none"
          autoCorrect={false}
          error={errors.url}
          editable={!isSaving}
        />
        {editError ? (
          <Banner
            testID="edit-announcement-error"
            tone="danger"
            title="Could not save changes"
            message={editError}
          />
        ) : null}
        <HStack gap={12} justify="space-between">
          <Button
            testID="edit-announcement-cancel-btn"
            variant="secondary"
            label="Cancel"
            disabled={isSaving}
            onPress={onCancel}
          />
          <Button
            testID="announcement-save-edit-btn"
            variant="primary"
            label="Save changes"
            loading={isSaving}
            disabled={isSaving}
            onPress={() => void handleSave()}
          />
        </HStack>
      </VStack>
    </Card>
  );
}

export interface DeleteAnnouncementModalProps {
  readonly visible: boolean;
  readonly isDeleting: boolean;
  readonly deleteError: string | null;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

/** Confirmation sheet for server-confirmed soft deletion of an announcement. */
export function DeleteAnnouncementModal({
  visible,
  isDeleting,
  deleteError,
  onCancel,
  onConfirm,
}: DeleteAnnouncementModalProps) {
  return (
    <Modal
      testID="announcement-delete-modal"
      visible={visible}
      onClose={onCancel}
      title="Delete announcement?"
      footer={
        <HStack gap={12} justify="space-between">
          <Button
            testID="announcement-delete-cancel-btn"
            variant="secondary"
            label="Cancel"
            disabled={isDeleting}
            onPress={onCancel}
          />
          <Button
            testID="announcement-delete-confirm-btn"
            variant="danger"
            label="Delete"
            loading={isDeleting}
            disabled={isDeleting}
            onPress={onConfirm}
          />
        </HStack>
      }
    >
      <VStack gap={8}>
        <Text variant="bodySmall" tone="secondary">
          This removes the announcement and any attached images for all students and staff.
        </Text>
        {deleteError ? (
          <Banner
            testID="announcement-delete-error"
            tone="danger"
            title="Delete failed"
            message={deleteError}
          />
        ) : null}
      </VStack>
    </Modal>
  );
}
