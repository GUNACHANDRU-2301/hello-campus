import React from 'react';

import { Button, HStack } from '../../components';
import type { AnnouncementItemModel, UpdateAnnouncementInput } from '../../repositories/types';
import { AnnouncementEditCard, DeleteAnnouncementModal } from './AnnouncementManageModals';

export function AnnouncementDetailManageSection({
  announcement,
  canManage,
  isEditing,
  setIsEditing,
  deleteVisible,
  setDeleteVisible,
  isUpdating,
  editError,
  isDeleting,
  deleteError,
  onSaveEdit,
  onConfirmDelete,
  onClearManageErrors,
}: {
  readonly announcement: AnnouncementItemModel;
  readonly canManage: boolean;
  readonly isEditing: boolean;
  readonly setIsEditing: React.Dispatch<React.SetStateAction<boolean>>;
  readonly deleteVisible: boolean;
  readonly setDeleteVisible: React.Dispatch<React.SetStateAction<boolean>>;
  readonly isUpdating: boolean;
  readonly editError: string | null;
  readonly isDeleting: boolean;
  readonly deleteError: string | null;
  readonly onSaveEdit?: (input: UpdateAnnouncementInput) => Promise<boolean>;
  readonly onConfirmDelete?: () => void;
  readonly onClearManageErrors?: () => void;
}) {
  if (!canManage || !onSaveEdit || !onConfirmDelete) return null;

  return (
    <>
      {isEditing ? (
        <AnnouncementEditCard
          key={announcement.id}
          announcement={announcement}
          isSaving={isUpdating}
          editError={editError}
          onCancel={() => {
            onClearManageErrors?.();
            setIsEditing(false);
          }}
          onSave={onSaveEdit}
        />
      ) : null}

      <HStack gap={12}>
        <Button
          testID="announcement-edit-btn"
          variant="secondary"
          size="sm"
          label={isEditing ? 'Close edit' : 'Edit'}
          onPress={() => {
            onClearManageErrors?.();
            setIsEditing((prev) => !prev);
          }}
        />
        <Button
          testID="announcement-delete-btn"
          variant="danger"
          size="sm"
          label="Delete"
          onPress={() => {
            onClearManageErrors?.();
            setDeleteVisible(true);
          }}
        />
      </HStack>

      <DeleteAnnouncementModal
        visible={deleteVisible}
        isDeleting={isDeleting}
        deleteError={deleteError}
        onCancel={() => {
          if (!isDeleting) setDeleteVisible(false);
        }}
        onConfirm={() => onConfirmDelete()}
      />
    </>
  );
}
