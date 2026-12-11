import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import type {
  RefreshDeviceTokenInput,
  RegisterDeviceTokenInput,
  UnregisterDeviceTokenInput,
  UpdateNotificationPreferencesInput,
} from './pushDevices.schema';
import type { PushDevicesService } from './pushDevices.service';

export function createPushDevicesController(service: PushDevicesService) {
  return {
    registerDevice: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const result = await service.registerDevice(
          req.authUser,
          req.body as RegisterDeviceTokenInput
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    refreshDevice: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const result = await service.refreshDevice(
          req.authUser,
          req.body as RefreshDeviceTokenInput
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    unregisterDevice: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const body = req.body as UnregisterDeviceTokenInput;
        const result = await service.unregisterDevice(req.authUser, body.token);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    deleteDevice: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const body = req.body as UnregisterDeviceTokenInput;
        await service.unregisterDevice(req.authUser, body.token);
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },

    getPreferences: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const result = await service.getPreferences(req.authUser);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    updatePreferences: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const result = await service.updatePreferences(
          req.authUser,
          req.body as UpdateNotificationPreferencesInput
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  };
}
