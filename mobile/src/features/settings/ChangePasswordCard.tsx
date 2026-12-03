import React from 'react';

import { Banner, Button, Card, SectionHeader, TextInput, VStack } from '../../components';

export interface ChangePasswordCardProps {
  readonly currentPassword: string;
  readonly newPassword: string;
  readonly confirmPassword: string;
  readonly errors: { readonly current?: string; readonly next?: string; readonly confirm?: string };
  readonly isSubmitting: boolean;
  readonly submitError: string | null;
  readonly submitSuccess: string | null;
  readonly onChangeCurrent: (val: string) => void;
  readonly onChangeNew: (val: string) => void;
  readonly onChangeConfirm: (val: string) => void;
  readonly onSubmit: () => void;
}

/** Account password update card backed exclusively by AuthRepository.changePassword. */
export function ChangePasswordCard({
  currentPassword,
  newPassword,
  confirmPassword,
  errors,
  isSubmitting,
  submitError,
  submitSuccess,
  onChangeCurrent,
  onChangeNew,
  onChangeConfirm,
  onSubmit,
}: ChangePasswordCardProps) {
  return (
    <VStack gap={8} testID="change-password-section">
      <SectionHeader title="Security" subtitle="Update your account password" />
      <Card variant="elevated" padding={16}>
        <VStack gap={12}>
          <TextInput
            testID="change-pw-current-input"
            label="Current Password"
            placeholder="Enter current password"
            isPassword
            value={currentPassword}
            onChangeText={onChangeCurrent}
            error={errors.current}
            editable={!isSubmitting}
          />
          <TextInput
            testID="change-pw-new-input"
            label="New Password"
            placeholder="At least 8 characters"
            isPassword
            value={newPassword}
            onChangeText={onChangeNew}
            error={errors.next}
            editable={!isSubmitting}
          />
          <TextInput
            testID="change-pw-confirm-input"
            label="Confirm New Password"
            placeholder="Re-enter new password"
            isPassword
            value={confirmPassword}
            onChangeText={onChangeConfirm}
            error={errors.confirm}
            editable={!isSubmitting}
          />

          {submitError ? (
            <Banner
              testID="change-pw-error"
              tone="danger"
              title="Could not change password"
              message={submitError}
            />
          ) : null}

          {submitSuccess ? (
            <Banner
              testID="change-pw-success"
              tone="success"
              title="Password updated"
              message={submitSuccess}
            />
          ) : null}

          <Button
            testID="change-pw-submit-btn"
            variant="secondary"
            label="Update Password"
            loading={isSubmitting}
            disabled={isSubmitting}
            onPress={onSubmit}
          />
        </VStack>
      </Card>
    </VStack>
  );
}
