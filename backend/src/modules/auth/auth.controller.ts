import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError } from '../../errors/AppError';
import type { ChangePasswordInput, LoginInput, LogoutInput, RefreshInput } from './auth.schema';
import type { AuthService } from './auth.service';

export function createAuthController(service: AuthService) {
  return {
    login: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await service.login(req.body as LoginInput, req.requestId);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    refresh: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await service.refresh(req.body as RefreshInput, req.requestId);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    logout: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        await service.logout(req.authUser.id, req.body as LogoutInput, req.requestId);
        res.status(200).json({ message: 'Signed out cleanly' });
      } catch (err) {
        next(err);
      }
    },

    changePassword: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        await service.changePassword(
          req.authUser.id,
          req.body as ChangePasswordInput,
          req.requestId
        );
        res.status(200).json({ message: 'Password updated cleanly' });
      } catch (err) {
        next(err);
      }
    },

    getMe: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const user = await service.getMe(req.authUser.id);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },
  };
}
