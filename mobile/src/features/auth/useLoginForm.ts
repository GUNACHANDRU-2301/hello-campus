import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { BackendNotConnectedError, defaultAuthRepository } from '../../repositories/authRepository';
import type { AuthRepository } from '../../repositories/types';
import { useSessionStore } from '../../store/sessionStore';

export interface LoginFieldErrors {
  readonly identifier?: string;
  readonly password?: string;
}

export function validateLoginFields(identifier: string, password: string): LoginFieldErrors {
  const errors: { identifier?: string; password?: string } = {};
  const trimmedId = identifier.trim();

  if (!trimmedId) {
    errors.identifier = 'Enter your register number, staff ID, or email.';
  } else if (trimmedId.length < 2) {
    errors.identifier = 'Identifier must be at least 2 characters.';
  }

  if (!password) {
    errors.password = 'Enter your password.';
  } else if (password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }

  return errors;
}

/**
 * Form state, validation, and AuthRepository login mutation hook for LoginScreen.
 */
export function useLoginForm(repository: AuthRepository = defaultAuthRepository) {
  const queryClient = useQueryClient();
  const setSession = useSessionStore((s) => s.setSession);
  const [identifier, setIdentifierState] = useState('');
  const [password, setPasswordState] = useState('');
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [submitError, setSubmitError] = useState<{ title: string; message: string } | null>(null);
  const isSubmittingRef = useRef(false);

  const mutation = useMutation({
    mutationFn: async (vars: { identifier: string; password: string }) =>
      repository.login(vars.identifier.trim(), vars.password),
    onSuccess: (session) => {
      setSubmitError(null);
      queryClient.clear();
      setSession(session, 'verified');
    },
    onError: (err: unknown) => {
      const title =
        err instanceof BackendNotConnectedError ? 'Server not connected' : 'Sign in failed';
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Unable to sign in right now.';
      setSubmitError({ title, message });
    },
    onSettled: () => {
      isSubmittingRef.current = false;
    },
  });

  const setIdentifier = useCallback((value: string) => {
    setIdentifierState(value);
    setFieldErrors((prev) => (prev.identifier ? { ...prev, identifier: undefined } : prev));
    setSubmitError(null);
  }, []);

  const setPassword = useCallback((value: string) => {
    setPasswordState(value);
    setFieldErrors((prev) => (prev.password ? { ...prev, password: undefined } : prev));
    setSubmitError(null);
  }, []);

  const submit = useCallback(() => {
    if (isSubmittingRef.current || mutation.isPending) {
      return;
    }
    const errors = validateLoginFields(identifier, password);
    if (errors.identifier || errors.password) {
      setFieldErrors(errors);
      return;
    }
    isSubmittingRef.current = true;
    setFieldErrors({});
    setSubmitError(null);
    mutation.mutate({ identifier, password });
  }, [identifier, mutation, password]);

  return {
    identifier,
    password,
    fieldErrors,
    submitError,
    isLoading: mutation.isPending,
    supportsPasswordReset: repository.supportsPasswordReset(),
    setIdentifier,
    setPassword,
    submit,
    clearSubmitError: () => setSubmitError(null),
  };
}
