import { create } from 'zustand';

import type { AuthSession, UserRole } from '../repositories/types';

export interface SessionState {
  readonly session: AuthSession | null;
  readonly isDevPreview: boolean;
  readonly setSession: (session: AuthSession) => void;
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
  setSession: (session) => set({ session, isDevPreview: false }),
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
  clearSession: () => set({ session: null, isDevPreview: false }),
  setDevPreviewRole: (role) => {
    if (!__DEV__) {
      return;
    }
    if (role === null) {
      set({ session: null, isDevPreview: false });
      return;
    }
    set({ session: DEV_PREVIEW_USERS[role], isDevPreview: true });
  },
}));
