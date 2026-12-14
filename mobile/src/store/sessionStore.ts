import { create } from 'zustand';

import type { AuthSession, UserRole } from '../repositories/types';

export type SessionAuthStatus =
  | 'hydrating'
  | 'authenticated_verified'
  | 'authenticated_cached'
  | 'unauthenticated';

export interface SessionState {
  readonly session: AuthSession | null;
  readonly isDevPreview: boolean;
  readonly sessionStatus: SessionAuthStatus;
  readonly isSessionOffline: boolean;
  readonly authEpoch: number;
  readonly setSession: (session: AuthSession, mode?: 'verified' | 'cached') => void;
  readonly beginSessionHydration: () => void;
  readonly markSessionVerified: (session: AuthSession) => void;
  readonly markSessionOfflinePending: () => void;
  readonly beginAuthTransition: () => number;
  readonly requirePasswordChange: () => void;
  readonly clearSession: () => void;
  /**
   * DEV-ONLY helper for previewing role-based navigators before backend login is wired.
   * Strictly gated to `__DEV__` and never represents authenticated backend access.
   */
  readonly setDevPreviewRole: (role: UserRole | null) => void;
}

const DEV_PREVIEW_USERS: Record<UserRole, AuthSession> = {
  student: {
    accessToken: 'dev-preview-token-student',
    user: {
      id: 'dev-student-preview',
      fullName: 'Student Preview',
      email: 'student.preview@hellocampus.local',
      role: 'student',
      department: 'Department',
    },
  },
  faculty: {
    accessToken: 'dev-preview-token-faculty',
    user: {
      id: 'dev-faculty-preview',
      fullName: 'Faculty Preview',
      email: 'faculty.preview@hellocampus.local',
      role: 'faculty',
      department: 'Department',
    },
  },
  admin: {
    accessToken: 'dev-preview-token-admin',
    user: {
      id: 'dev-admin-preview',
      fullName: 'Admin Preview',
      email: 'admin.preview@hellocampus.local',
      role: 'admin',
      department: 'Administration',
    },
  },
};

export const useSessionStore = create<SessionState>((set) => ({
  session: null,
  isDevPreview: false,
  sessionStatus: 'unauthenticated',
  isSessionOffline: false,
  authEpoch: 0,
  setSession: (session, mode = 'verified') =>
    set({
      session,
      isDevPreview: false,
      sessionStatus: mode === 'cached' ? 'authenticated_cached' : 'authenticated_verified',
      isSessionOffline: mode === 'cached',
    }),
  beginSessionHydration: () => set({ sessionStatus: 'hydrating' }),
  markSessionVerified: (session) =>
    set({
      session,
      isDevPreview: false,
      sessionStatus: 'authenticated_verified',
      isSessionOffline: false,
    }),
  markSessionOfflinePending: () =>
    set((state) =>
      state.session
        ? {
            sessionStatus: 'authenticated_cached',
            isSessionOffline: true,
          }
        : state
    ),
  beginAuthTransition: () => {
    let nextEpoch = 0;
    set((state) => {
      nextEpoch = state.authEpoch + 1;
      return { authEpoch: nextEpoch };
    });
    return nextEpoch;
  },
  requirePasswordChange: () =>
    set((state) =>
      state.session
        ? {
            session: {
              ...state.session,
              user: { ...state.session.user, mustRotatePassword: true },
            },
            isDevPreview: false,
          }
        : state
    ),
  clearSession: () =>
    set((state) => ({
      session: null,
      isDevPreview: false,
      sessionStatus: 'unauthenticated',
      isSessionOffline: false,
      authEpoch: state.authEpoch + 1,
    })),
  setDevPreviewRole: (role) => {
    if (!__DEV__) {
      return;
    }
    if (role === null) {
      set((state) => ({
        session: null,
        isDevPreview: false,
        sessionStatus: 'unauthenticated',
        isSessionOffline: false,
        authEpoch: state.authEpoch + 1,
      }));
      return;
    }
    set({
      session: DEV_PREVIEW_USERS[role],
      isDevPreview: true,
      sessionStatus: 'authenticated_verified',
      isSessionOffline: false,
    });
  },
}));
