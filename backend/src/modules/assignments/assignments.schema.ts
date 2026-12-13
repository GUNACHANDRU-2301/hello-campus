import { z } from 'zod';

const parseBooleanField = z.preprocess((val) => {
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true') return true;
    if (lower === 'false') return false;
  }
  return val;
}, z.boolean());

export const assignmentIdParamSchema = z.object({
  assignmentId: z.string().uuid(),
});

export const createAssignmentBodySchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(180),
  description: z.string().trim().min(5, 'Description must be at least 5 characters').max(4000),
  dueAtIso: z.string().datetime({ offset: true, message: 'dueAtIso must be an ISO-8601 datetime' }),
  classOrCourseCode: z.string().trim().min(1).max(64).optional(),
  courseCode: z.string().trim().min(1).max(32).optional(),
  classId: z.string().uuid().optional(),
  subjectTitle: z.string().trim().min(1).max(160).optional(),
  courseTitle: z.string().trim().min(1).max(160).optional(),
  allowResubmission: parseBooleanField.default(true),
  allowLateSubmission: parseBooleanField.default(true),
}).refine(
  (body) => Boolean(body.subjectTitle || body.courseTitle || body.courseCode || body.classOrCourseCode),
  { message: 'A subject title or legacy course code is required' }
);

export const commentsQuerySchema = z.object({
  studentId: z.string().uuid().optional(),
});

export const createCommentBodySchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
  studentId: z.string().uuid().optional(),
  visibility: z.enum(['private', 'classWide']).optional(),
});

export type CreateAssignmentBody = z.infer<typeof createAssignmentBodySchema>;
export type CreateCommentBody = z.infer<typeof createCommentBodySchema>;
