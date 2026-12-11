import { apiRequest } from '../api/apiClient';
import { type BackendAuthUserDto, mapServerRolesToMobileRole } from '../api/authMapper';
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
    return mapAuthUserToProfileDetails(res.user);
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
