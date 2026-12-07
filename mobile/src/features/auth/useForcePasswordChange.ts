import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { BackendNotConnectedError, defaultAuthRepository } from '../../repositories/authRepository';
import type { AuthRepository } from '../../repositories/types';
import { useSessionStore } from '../../store/sessionStore';
import { validateNewPasswordInput } from './passwordValidation';

/** Coordinates forced initial password rotation and fresh token re-authentication cleanly. */
export function useForcePasswordChange(repository: AuthRepository = defaultAuthRepository) {
  const queryClient = useQueryClient();
  const session = useSessionStore((s) => s.session);
  const setSession = useSessionStore((s) => s.setSession);
  const clearSession = useSessionStore((s) => s.clearSession);

  const [currentPassword, setCurrentPasswordState] = useState('');
  const [newPassword, setNewPasswordState] = useState('');
  const [confirmPassword, setConfirmPasswordState] = useState('');
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isSubmittingRef = useRef(false);

  const mutation = useMutation({
    mutationFn: async (vars: { readonly current: string; readonly next: string }) => {
      if (!repository.changePassword) {
        throw new BackendNotConnectedError();
      }
      await repository.changePassword({
        currentPassword: vars.current,
        newPassword: vars.next,
      });
      try {
        const loginId = session?.user.email ?? session?.user.rollOrStaffId ?? '';
        return await repository.login(loginId, vars.next);
      } catch {
        await repository.logout().catch(() => {});
        queryClient.clear();
        clearSession();
        throw new Error('Password updated. Please sign in with your new password.');
      }
    },
    onSuccess: (nextSession) => {
      setSubmitError(null);
      setCurrentPasswordState('');
      setNewPasswordState('');
      setConfirmPasswordState('');
      queryClient.clear();
      setSession({
        ...nextSession,
        user: { ...nextSession.user, mustRotatePassword: false },
      });
    },
    onError: (err: unknown) => {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Could not update password. Please try again.';
      setSubmitError(message);
    },
    onSettled: () => {
      isSubmittingRef.current = false;
    },
  });

  const submit = useCallback(() => {
    if (isSubmittingRef.current || mutation.isPending) return;
    const nextErrors = validateNewPasswordInput({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    setErrors(nextErrors);
    if (nextErrors.current || nextErrors.next || nextErrors.confirm) return;
    isSubmittingRef.current = true;
    setSubmitError(null);
    mutation.mutate({ current: currentPassword, next: newPassword });
  }, [confirmPassword, currentPassword, mutation, newPassword]);

  const signOut = useCallback(async () => {
    await repository.logout().catch(() => {});
    queryClient.clear();
    clearSession();
  }, [clearSession, queryClient, repository]);

  return {
    accountLabel: session?.user.rollOrStaffId ?? session?.user.email ?? '',
    currentPassword,
    newPassword,
    confirmPassword,
    errors,
    submitError,
    isLoading: mutation.isPending,
    setCurrentPassword: (val: string) => {
      setCurrentPasswordState(val);
      setErrors((p) => (p.current ? { ...p, current: undefined } : p));
      setSubmitError(null);
    },
    setNewPassword: (val: string) => {
      setNewPasswordState(val);
      setErrors((p) => (p.next ? { ...p, next: undefined } : p));
      setSubmitError(null);
    },
    setConfirmPassword: (val: string) => {
      setConfirmPasswordState(val);
      setErrors((p) => (p.confirm ? { ...p, confirm: undefined } : p));
      setSubmitError(null);
    },
    submit,
    signOut,
  };
}
