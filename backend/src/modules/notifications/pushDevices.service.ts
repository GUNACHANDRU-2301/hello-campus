import type { Logger } from 'pino';

import { ForbiddenError } from '../../errors/AppError';
import type { AuthenticatedUser } from '../auth/auth.types';
import type {
  NotificationPreferencesRecord,
  PushDevicesRepository,
} from './pushDevices.repository';
import type { RefreshDeviceTokenInput, RegisterDeviceTokenInput } from './pushDevices.schema';

export interface RegisteredDeviceDto {
  readonly id: string;
  readonly platform: string;
  readonly deviceLabel: string | null;
  readonly isActive: boolean;
  readonly lastUsedAtIso: string;
}

export interface PushDevicesService {
  registerDevice(
    actor: AuthenticatedUser,
    input: RegisterDeviceTokenInput
  ): Promise<{ readonly device: RegisteredDeviceDto }>;
  refreshDevice(
    actor: AuthenticatedUser,
    input: RefreshDeviceTokenInput
  ): Promise<{ readonly device: RegisteredDeviceDto; readonly previousDeactivated: boolean }>;
  unregisterDevice(
    actor: AuthenticatedUser,
    token: string
  ): Promise<{ readonly deactivated: boolean }>;
  getPreferences(actor: AuthenticatedUser): Promise<NotificationPreferencesRecord>;
  updatePreferences(
    actor: AuthenticatedUser,
    prefs: NotificationPreferencesRecord
  ): Promise<NotificationPreferencesRecord>;
}

/** Coordinates strict-ownership FCM device token lifecycle and user notification preferences. */
export function createPushDevicesService(
  repo: PushDevicesRepository,
  logger?: Logger
): PushDevicesService {
  async function assertAndDeactivateOwnedToken(userId: string, token: string): Promise<boolean> {
    const existing = await repo.findTokenOwner(token);
    if (!existing) return false;
    if (existing.userId !== userId) {
      throw new ForbiddenError('You cannot unregister another user device token');
    }
    return repo.deactivateOwnToken(userId, token);
  }

  function toDeviceDto(row: {
    readonly id: string;
    readonly platform: string;
    readonly deviceLabel: string | null;
    readonly isActive: boolean;
    readonly lastUsedAt: Date;
  }): RegisteredDeviceDto {
    return {
      id: row.id,
      platform: row.platform,
      deviceLabel: row.deviceLabel,
      isActive: row.isActive,
      lastUsedAtIso: row.lastUsedAt.toISOString(),
    };
  }

  return {
    async registerDevice(actor, input) {
      const saved = await repo.upsertDeviceToken({
        userId: actor.id,
        token: input.token,
        platform: input.platform,
        deviceLabel: input.deviceLabel,
      });
      logger?.info(
        { userId: actor.id, deviceId: saved.id, platform: saved.platform },
        'FCM device token registered'
      );
      return { device: toDeviceDto(saved) };
    },

    async refreshDevice(actor, input) {
      const previousDeactivated =
        input.previousToken && input.previousToken !== input.token
          ? await assertAndDeactivateOwnedToken(actor.id, input.previousToken)
          : false;
      const saved = await repo.upsertDeviceToken({
        userId: actor.id,
        token: input.token,
        platform: input.platform,
        deviceLabel: input.deviceLabel,
      });
      logger?.info(
        {
          userId: actor.id,
          deviceId: saved.id,
          platform: saved.platform,
          previousDeactivated,
        },
        'FCM device token refreshed'
      );
      return { device: toDeviceDto(saved), previousDeactivated };
    },

    async unregisterDevice(actor, token) {
      const deactivated = await assertAndDeactivateOwnedToken(actor.id, token);
      logger?.info({ userId: actor.id, deactivated }, 'FCM device token unregistered');
      return { deactivated };
    },

    getPreferences(actor) {
      return repo.getPreferences(actor.id);
    },

    updatePreferences(actor, prefs) {
      return repo.upsertPreferences(actor.id, prefs);
    },
  };
}
