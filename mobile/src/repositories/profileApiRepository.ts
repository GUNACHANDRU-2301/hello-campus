import { apiRequest } from '../api/apiClient';
import { type BackendAuthUserDto, mapServerRolesToMobileRole } from '../api/authMapper';
import { savePersistedSessionUser } from '../api/tokenStorage';
import { useSessionStore } from '../store/sessionStore';
import type {
  NotificationPreferences,
  ProfileRepository,
  ReadOnlyProfileDetails,
} from './types';

function mapAuthUserToProfileDetails(user: BackendAuthUserDto): ReadOnlyProfileDetails {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: mapServerRolesToMobileRole(user.roles),
    department: user.department ?? 'Campus',
    ...(user.classOrSection ? { classOrSection: user.classOrSection } : {}),
    ...(user.rollOrStaffId ? { rollOrStaffId: user.rollOrStaffId } : {}),
  };
}

/** Live Profile & Notification Preferences repository backed by `/api/v1/auth/me` and `/api/v1/notifications/preferences`. */
export const realProfileRepository: ProfileRepository = {
  async getProfile(): Promise<ReadOnlyProfileDetails> {
    const res = await apiRequest<{ readonly user: BackendAuthUserDto }>('/api/v1/auth/me');
    const details = mapAuthUserToProfileDetails(res.user);
    const store = useSessionStore.getState();
    const cur = store.session;
    if (!store.isDevPreview && cur && cur.user.id === details.id) {
      const changed =
        cur.user.fullName !== details.fullName ||
        cur.user.rollOrStaffId !== details.rollOrStaffId ||
        cur.user.department !== details.department ||
        cur.user.classOrSection !== details.classOrSection;
      if (changed) {
        const startEpoch = store.authEpoch;
        const nextUser = {
          ...cur.user,
          fullName: details.fullName,
          department: details.department,
          ...(details.classOrSection ? { classOrSection: details.classOrSection } : {}),
          ...(details.rollOrStaffId ? { rollOrStaffId: details.rollOrStaffId } : {}),
        };
        store.markSessionVerified({ ...cur, user: nextUser });
        void savePersistedSessionUser(
          nextUser,
          () => useSessionStore.getState().authEpoch !== startEpoch
        );
      }
    }
    return details;
  },

  async getNotificationPreferences(): Promise<NotificationPreferences> {
    return apiRequest<NotificationPreferences>('/api/v1/notifications/preferences');
  },

  async updateNotificationPreferences(
    prefs: NotificationPreferences
  ): Promise<NotificationPreferences> {
    return apiRequest<NotificationPreferences>('/api/v1/notifications/preferences', {
      method: 'PUT',
      body: prefs,
    });
  },
};
