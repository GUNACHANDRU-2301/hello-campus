import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const hhmmRegex = /^\d{1,2}:\d{2}$/;

const optionalBool = z.preprocess((val) => {
  if (val === 'true' || val === true) return true;
  if (val === 'false' || val === false) return false;
  return val;
}, z.boolean());

const stringArrayOrCsv = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return undefined;
  if (Array.isArray(val)) return val as unknown[];
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        if (Array.isArray(parsed)) return parsed as unknown[];
      } catch {
        return [trimmed];
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return val;
}, z.array(z.string().uuid()));

export const eventCategorySchema = z.enum([
  'academic',
  'cultural',
  'sports',
  'workshop',
  'seminar',
  'club',
  'placement',
  'campus',
]);

export const eventVisibilitySchema = z.enum(['college', 'department', 'class']);

export const eventWorkflowStatusSchema = z.enum([
  'draft',
  'pending_approval',
  'published',
  'cancelled',
  'postponed',
]);

export const eventIdParamSchema = z.object({
  eventId: z.string().uuid(),
});

export const listEventsQuerySchema = z.object({
  filter: z.enum(['today', 'upcoming', 'past', 'all']).default('all'),
  date: z.string().regex(isoDateRegex).optional(),
  category: eventCategorySchema.optional(),
  departmentId: z.string().uuid().optional(),
  workflowStatus: eventWorkflowStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
});

export const todayEventsQuerySchema = z.object({
  date: z.string().regex(isoDateRegex).optional(),
});

export const createEventBodySchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().min(1).max(6000),
  category: eventCategorySchema.default('campus'),
  venue: z.string().trim().min(2).max(160),
  organizingDepartmentId: z.string().uuid().nullable().optional(),
  visibility: eventVisibilitySchema,
  targetDepartmentId: z.string().uuid().nullable().optional(),
  targetClassIds: stringArrayOrCsv.optional(),
  startsAtIso: z.string().datetime({ offset: true }).optional(),
  endsAtIso: z.string().datetime({ offset: true }).optional(),
  startDate: z.string().regex(isoDateRegex).optional(),
  endDate: z.string().regex(isoDateRegex).optional(),
  startTime: z.string().regex(hhmmRegex).optional(),
  endTime: z.string().regex(hhmmRegex).optional(),
  isAllDay: optionalBool.default(false),
  registrationUrl: z.string().trim().max(512).nullable().optional(),
  publish: optionalBool.default(false),
  submitForApproval: optionalBool.default(false),
});

export const updateEventBodySchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().min(1).max(6000).optional(),
  category: eventCategorySchema.optional(),
  venue: z.string().trim().min(2).max(160).optional(),
  organizingDepartmentId: z.string().uuid().nullable().optional(),
  visibility: eventVisibilitySchema.optional(),
  targetDepartmentId: z.string().uuid().nullable().optional(),
  targetClassIds: stringArrayOrCsv.optional(),
  startsAtIso: z.string().datetime({ offset: true }).optional(),
  endsAtIso: z.string().datetime({ offset: true }).optional(),
  startDate: z.string().regex(isoDateRegex).optional(),
  endDate: z.string().regex(isoDateRegex).optional(),
  startTime: z.string().regex(hhmmRegex).optional(),
  endTime: z.string().regex(hhmmRegex).optional(),
  isAllDay: optionalBool.optional(),
  registrationUrl: z.string().trim().max(512).nullable().optional(),
  removePoster: optionalBool.optional(),
  removeAttachmentIds: stringArrayOrCsv.optional(),
});

export const statusReasonBodySchema = z.object({
  statusReason: z.string().trim().min(3).max(300),
});

export const postponeEventBodySchema = z.object({
  statusReason: z.string().trim().min(3).max(300),
  startsAtIso: z.string().datetime({ offset: true }).optional(),
  endsAtIso: z.string().datetime({ offset: true }).optional(),
  startDate: z.string().regex(isoDateRegex).optional(),
  endDate: z.string().regex(isoDateRegex).optional(),
  startTime: z.string().regex(hhmmRegex).optional(),
  endTime: z.string().regex(hhmmRegex).optional(),
  isAllDay: optionalBool.optional(),
});

export type ListEventsQuery = z.infer<typeof listEventsQuerySchema>;
export type TodayEventsQuery = z.infer<typeof todayEventsQuerySchema>;
export type CreateEventBody = z.infer<typeof createEventBodySchema>;
export type UpdateEventBody = z.infer<typeof updateEventBodySchema>;
export type StatusReasonBody = z.infer<typeof statusReasonBodySchema>;
export type PostponeEventBody = z.infer<typeof postponeEventBodySchema>;
