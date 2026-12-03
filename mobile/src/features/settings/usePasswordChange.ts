import { useMutation, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { useToast } from '../../components';
import { BackendNotConnectedError, defaultAuthRepository } from '../../repositories/authRepository';
import type { AuthRepository } from '../../repositories/types';

/** Coordinates password validation and repository-confirmed Change Password mutations. */
export function usePasswordChange(authRepository: AuthRepository = defaultAuthRepository) {
  const { showToast } = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const isSubmittingRef = useRef(false);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!authRepository.changePassword) {
        throw new BackendNotConnectedError();
      }
      return authRepository.changePassword({
        currentPassword,
        newPassword,
      });
    },
    onSuccess: () => {
      isSubmittingRef.current = false;
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSubmitError(null);
      const msg = 'Password updated cleanly.';
      setSubmitSuccess(msg);
      showToast({ tone: 'success', message: msg });
    },
    onError: (err) => {
      isSubmittingRef.current = false;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not change password.';
      setSubmitError(msg);
      setSubmitSuccess(null);
      showToast({ tone: 'danger', message: msg });
    },
  });

  const submitChangePassword = () => {
    if (isSubmittingRef.current || mutation.isPending) return;
    const nextErrors: { current?: string; next?: string; confirm?: string } = {};
    if (!currentPassword) nextErrors.current = 'Enter your current password.';
    if (newPassword.length < 8) nextErrors.next = 'New password must be at least 8 characters.';
    else if (newPassword === currentPassword) {
      nextErrors.next = 'New password must differ from current password.';
    }
    if (confirmPassword !== newPassword) nextErrors.confirm = 'Passwords do not match.';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    isSubmittingRef.current = true;
    setSubmitError(null);
    setSubmitSuccess(null);
    mutation.mutate();
  };

  return {
    currentPassword,
    setCurrentPassword: (val: string) => {
      setCurrentPassword(val);
      if (errors.current) setErrors((p) => ({ ...p, current: undefined }));
    },
    newPassword,
    setNewPassword: (val: string) => {
      setNewPassword(val);
      if (errors.next) setErrors((p) => ({ ...p, next: undefined }));
    },
    confirmPassword,
    setConfirmPassword: (val: string) => {
      setConfirmPassword(val);
      if (errors.confirm) setErrors((p) => ({ ...p, confirm: undefined }));
    },
    errors,
    submitChangePassword,
    isChangingPassword: mutation.isPending,
    submitError,
    submitSuccess,
  };
}

/** Reads read-only profile & notification preference queries cleanly. */
export function useProfileQueries(
  profileRepository: {
    getProfile: () => Promise<import('../../repositories/types').ReadOnlyProfileDetails>;
    getNotificationPreferences: () => Promise<
      import('../../repositories/types').NotificationPreferences
    >;
  },
  isAuthenticated: boolean
) {
  const profileQuery = useQuery({
    queryKey: ['profile-details', isAuthenticated ? 'auth' : 'guest'],
    queryFn: () => profileRepository.getProfile(),
  });

  const prefsQuery = useQuery({
    queryKey: ['notification-preferences', isAuthenticated ? 'auth' : 'guest'],
    queryFn: () => profileRepository.getNotificationPreferences(),
  });

  return { profileQuery, prefsQuery };
}
