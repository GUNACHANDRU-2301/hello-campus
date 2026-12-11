import type { PrismaClient } from '@prisma/client';

export interface FcmDeviceRecord {
  readonly id: string;
  readonly userId: string;
  readonly platform: string;
  readonly deviceLabel: string | null;
  readonly isActive: boolean;
  readonly lastUsedAt: Date;
}

export interface FcmTokenOwnerRecord {
  readonly id: string;
  readonly userId: string;
  readonly isActive: boolean;
}

export interface NotificationPreferencesRecord {
  readonly announcements: boolean;
  readonly assignments: boolean;
  readonly timetableAndAttendance: boolean;
}

export interface PushDevicesRepository {
  upsertDeviceToken(input: {
    readonly userId: string;
    readonly token: string;
    readonly platform: string;
    readonly deviceLabel?: string;
  }): Promise<FcmDeviceRecord>;
  findTokenOwner(token: string): Promise<FcmTokenOwnerRecord | null>;
  deactivateOwnToken(userId: string, token: string): Promise<boolean>;
  getPreferences(userId: string): Promise<NotificationPreferencesRecord>;
  upsertPreferences(
    userId: string,
    prefs: NotificationPreferencesRecord
  ): Promise<NotificationPreferencesRecord>;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferencesRecord = {
  announcements: true,
  assignments: true,
  timetableAndAttendance: true,
};

const DEVICE_SELECT = {
  id: true,
  userId: true,
  platform: true,
  deviceLabel: true,
  isActive: true,
  lastUsedAt: true,
} as const;

/** Prisma repository for FCM device tokens (strict user association) and notification preferences. */
export function createPushDevicesRepository(prisma: PrismaClient): PushDevicesRepository {
  return {
    upsertDeviceToken(input) {
      const now = new Date();
      return prisma.fcmDeviceToken.upsert({
        where: { token: input.token },
        create: {
          userId: input.userId,
          token: input.token,
          platform: input.platform,
          deviceLabel: input.deviceLabel ?? null,
          isActive: true,
          lastUsedAt: now,
        },
        update: {
          userId: input.userId,
          platform: input.platform,
          deviceLabel: input.deviceLabel ?? null,
          isActive: true,
          invalidatedAt: null,
          lastUsedAt: now,
        },
        select: DEVICE_SELECT,
      });
    },

    findTokenOwner(token) {
      return prisma.fcmDeviceToken.findUnique({
        where: { token },
        select: { id: true, userId: true, isActive: true },
      });
    },

    async deactivateOwnToken(userId, token) {
      const res = await prisma.fcmDeviceToken.updateMany({
        where: { token, userId, isActive: true },
        data: { isActive: false, invalidatedAt: new Date() },
      });
      return res.count > 0;
    },

    async getPreferences(userId) {
      const row = await prisma.notificationPreference.findUnique({
        where: { userId },
        select: { announcements: true, assignments: true, timetableAndAttendance: true },
      });
      return row ?? DEFAULT_NOTIFICATION_PREFERENCES;
    },

    upsertPreferences(userId, prefs) {
      return prisma.notificationPreference.upsert({
        where: { userId },
        create: {
          userId,
          announcements: prefs.announcements,
          assignments: prefs.assignments,
          timetableAndAttendance: prefs.timetableAndAttendance,
        },
        update: {
          announcements: prefs.announcements,
          assignments: prefs.assignments,
          timetableAndAttendance: prefs.timetableAndAttendance,
        },
        select: { announcements: true, assignments: true, timetableAndAttendance: true },
      });
    },
  };
}
