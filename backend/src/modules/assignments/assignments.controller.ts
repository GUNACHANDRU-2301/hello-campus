import type { NextFunction, Request, Response } from 'express';

import { UnauthorizedError, ValidationError } from '../../errors/AppError';
import type { CreateAssignmentBody, CreateCommentBody } from './assignments.schema';
import type { AssignmentsService } from './assignments.service';

export function createAssignmentsController(service: AssignmentsService) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const assignments = await service.listAssignments(req.authUser);
        res.status(200).json({ assignments });
      } catch (err) {
        next(err);
      }
    },

    listPendingReviews: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const pendingReviews = await service.listPendingReviews(req.authUser);
        res.status(200).json({ pendingReviews });
      } catch (err) {
        next(err);
      }
    },

    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const assignment = await service.createAssignment(
          req.authUser,
          req.body as CreateAssignmentBody,
          req.file
        );
        res.status(201).json({ assignment });
      } catch (err) {
        next(err);
      }
    },

    submit: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        if (!req.file) throw new ValidationError('Missing required submission file');
        const assignment = await service.submitAssignment(
          req.authUser,
          String(req.params.assignmentId),
          req.file
        );
        res.status(200).json({ assignment });
      } catch (err) {
        next(err);
      }
    },

    listSubmissions: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const submissions = await service.listSubmissions(
          req.authUser,
          String(req.params.assignmentId)
        );
        res.status(200).json({ submissions });
      } catch (err) {
        next(err);
      }
    },

    listComments: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const studentId = typeof req.query.studentId === 'string' ? req.query.studentId : undefined;
        const comments = await service.listComments(
          req.authUser,
          String(req.params.assignmentId),
          studentId
        );
        res.status(200).json({ comments });
      } catch (err) {
        next(err);
      }
    },

    postComment: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) throw new UnauthorizedError();
        const comment = await service.postComment(
          req.authUser,
          String(req.params.assignmentId),
          req.body as CreateCommentBody
        );
        res.status(201).json({ comment });
      } catch (err) {
        next(err);
      }
    },
  };
}
