import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError, ValidationError } from '../../errors/AppError';
import type { BulkAccountType } from './users.csv';
import type { CreateUserInput, ResetPasswordBodyInput, UpdateStudentInput } from './users.schema';
import type { UsersService } from './users.service';

export function createUsersController(service: UsersService) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const users = await service.list(req.authUser, req.query);
        res.status(200).json({ users });
      } catch (err) {
        next(err);
      }
    },

    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const user = await service.create(req.authUser, req.body as CreateUserInput);
        res.status(201).json({ user });
      } catch (err) {
        next(err);
      }
    },

    downloadImportTemplate: (req: Request, res: Response, next: NextFunction): void => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const accountType = (req.query.accountType as BulkAccountType | undefined) ?? 'STUDENT';
        const csv = service.getImportTemplate(accountType);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="hello-campus-${accountType.toLowerCase()}-import-template.csv"`
        );
        res.status(200).send(csv);
      } catch (err) {
        next(err);
      }
    },

    previewImport: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        if (!req.file) throw new ValidationError('CSV file is required');
        const { accountType } = req.body as { accountType: BulkAccountType };
        const preview = await service.previewImport(req.authUser, accountType, req.file.buffer);
        res.status(200).json({ preview });
      } catch (err) {
        next(err);
      }
    },

    commitImport: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        if (!req.file) throw new ValidationError('CSV file is required');
        const { accountType } = req.body as { accountType: BulkAccountType };
        const result = await service.commitImport(
          req.authUser,
          accountType,
          req.file.buffer,
          req.requestId
        );
        res.status(201).json({ result });
      } catch (err) {
        next(err);
      }
    },

    unlock: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const { userId } = req.params as { userId: string };
        const user = await service.unlockUser(req.authUser, userId, req.requestId);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },

    resetPassword: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const { userId } = req.params as { userId: string };
        const body = req.body as ResetPasswordBodyInput;
        const result = await service.resetUserPassword(
          req.authUser,
          userId,
          body.temporaryPassword,
          req.requestId
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    deactivate: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const { userId } = req.params as { userId: string };
        const user = await service.deactivateUser(req.authUser, userId, req.requestId);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },

    reactivate: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const { userId } = req.params as { userId: string };
        const user = await service.reactivateUser(req.authUser, userId, req.requestId);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },

    updateStudent: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const { userId } = req.params as { userId: string };
        const user = await service.updateStudentDetails(
          req.authUser,
          userId,
          req.body as UpdateStudentInput,
          req.requestId
        );
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },
  };
}
