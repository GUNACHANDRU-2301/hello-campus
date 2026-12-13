import { z } from 'zod';

const parseBooleanField = z.preprocess((val) => {
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true') return true;
    if (lower === 'false') return false;
  }
  return val;
}, z.boolean());

const parseOptionalAltTexts = z.preprocess(
  (val) => {
    if (val === undefined || val === null || val === '') return undefined;
    if (Array.isArray(val)) return val as unknown[];
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return undefined;
      if (trimmed.startsWith('[')) {
        try {
          return JSON.parse(trimmed) as unknown;
        } catch {
          return [trimmed];
        }
      }
      return [trimmed];
    }
    return val;
  },
  z.array(z.string().trim().max(240)).max(3).optional()
);

const parseOptionalUuidArray = z.preprocess(
  (val) => {
    if (val === undefined || val === null || val === '') return undefined;
    if (Array.isArray(val)) return val as unknown[];
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return undefined;
      if (trimmed.startsWith('[')) {
        try {
          return JSON.parse(trimmed) as unknown;
        } catch {
          return [trimmed];
        }
      }
      if (trimmed.includes(',')) {
        return trimmed
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
      }
      return [trimmed];
    }
    return val;
  },
  z.array(z.string().uuid()).max(50).optional()
);

const optionalTrimmedText = (max: number) => z.string().trim().max(max).optional();
const nullableTrimmedText = (max: number) => z.string().trim().max(max).nullable().optional();
const optionalIsoDatetime = z.string().datetime({ offset: true }).optional();
const nullableIsoDatetime = z.string().datetime({ offset: true }).nullable().optional();

export const announcementIdParamSchema = z.object({
  announcementId: z.string().uuid(),
});

export const listAnnouncementsQuerySchema = z.object({
  category: z.enum(['academic', 'exam', 'campus', 'urgent']).optional(),
  priority: z.enum(['normal', 'important', 'urgent', 'high']).optional(),
  unreadOnly: parseBooleanField.optional(),
  pinnedOnly: parseBooleanField.optional(),
  search: z.string().trim().max(120).optional(),
});

export const createAnnouncementBodySchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(180),
  body: z.string().trim().min(5, 'Announcement message must be at least 5 characters').max(5000),
  audience: z.enum(['class', 'department', 'all']),
  targetClassId: z.string().uuid().optional(),
  targetClassIds: parseOptionalUuidArray,
  targetDepartmentId: z.string().uuid().optional(),
  category: z.enum(['academic', 'exam', 'campus', 'urgent']).default('academic'),
  priority: z.enum(['normal', 'important', 'urgent', 'high']).default('normal'),
  isPinned: parseBooleanField.default(false),
  publishedAtIso: optionalIsoDatetime,
  eventTitle: optionalTrimmedText(180),
  registrationUrl: optionalTrimmedText(512),
  registrationDeadlineIso: optionalIsoDatetime,
  eventStartIso: optionalIsoDatetime,
  eventEndIso: optionalIsoDatetime,
  venue: optionalTrimmedText(160),
  imageAltTexts: parseOptionalAltTexts,
});

export const updateAnnouncementBodySchema = z
  .object({
    title: z.string().trim().min(3).max(180).optional(),
    body: z.string().trim().min(5).max(5000).optional(),
    category: z.enum(['academic', 'exam', 'campus', 'urgent']).optional(),
    priority: z.enum(['normal', 'important', 'urgent', 'high']).optional(),
    isPinned: parseBooleanField.optional(),
    eventTitle: nullableTrimmedText(180),
    registrationUrl: nullableTrimmedText(512),
    registrationDeadlineIso: nullableIsoDatetime,
    eventStartIso: nullableIsoDatetime,
    eventEndIso: nullableIsoDatetime,
    venue: nullableTrimmedText(160),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one editable announcement field',
  });

export type ListAnnouncementsQuery = z.infer<typeof listAnnouncementsQuerySchema>;
export type CreateAnnouncementBody = z.infer<typeof createAnnouncementBodySchema>;
export type UpdateAnnouncementBody = z.infer<typeof updateAnnouncementBodySchema>;
