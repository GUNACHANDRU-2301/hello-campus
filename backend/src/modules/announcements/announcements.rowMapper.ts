import type { AnnouncementRawRecord } from './announcements.types';

export const ANNOUNCEMENT_INCLUDE = {
  targetClass: { select: { departmentId: true } },
  targetClasses: {
    select: { classId: true, classSection: { select: { departmentId: true } } },
  },
  authorUser: { select: { fullName: true } },
  images: {
    orderBy: { sortOrder: 'asc' as const },
    include: {
      file: {
        select: { originalName: true, detectedMimeType: true, sizeBytes: true },
      },
    },
  },
  attachments: {
    orderBy: { sortOrder: 'asc' as const },
    include: {
      file: {
        select: { originalName: true, detectedMimeType: true, sizeBytes: true },
      },
    },
  },
} as const;

export interface RawPrismaAnnouncementRow {
  id: string;
  title: string;
  body: string;
  category: 'ACADEMIC' | 'EXAM' | 'CAMPUS' | 'URGENT';
  priority: 'NORMAL' | 'IMPORTANT' | 'URGENT' | 'HIGH';
  audience: 'CLASS' | 'DEPARTMENT' | 'ALL';
  targetClassId: string | null;
  targetDepartmentId: string | null;
  isPinned: boolean;
  publishedAt: Date;
  editedAt: Date | null;
  deletedAt: Date | null;
  deletedByUserId: string | null;
  eventTitle: string | null;
  registrationUrl: string | null;
  registrationDeadline: Date | null;
  eventStart: Date | null;
  eventEnd: Date | null;
  venue: string | null;
  authorUserId: string;
  authorFacultyId: string | null;
  targetClass: { departmentId: string } | null;
  targetClasses: { classId: string; classSection: { departmentId: string } }[];
  authorUser: { fullName: string };
  images: {
    id: string;
    fileId: string;
    width: number;
    height: number;
    altText: string | null;
    sortOrder: number;
    file: { originalName: string; detectedMimeType: string; sizeBytes: number };
  }[];
  attachments: {
    id: string;
    fileId: string;
    sortOrder: number;
    file: { originalName: string; detectedMimeType: string; sizeBytes: number };
  }[];
  reads?: { id: string }[];
}

export function mapRawAnnouncement(row: RawPrismaAnnouncementRow): AnnouncementRawRecord {
  const targetClassIds = [
    ...new Set([
      ...(row.targetClassId ? [row.targetClassId] : []),
      ...row.targetClasses.map((t) => t.classId),
    ]),
  ];
  const targetClassDepartmentIds = [
    ...new Set([
      ...(row.targetClass?.departmentId ? [row.targetClass.departmentId] : []),
      ...row.targetClasses.map((t) => t.classSection.departmentId),
    ]),
  ];

  return {
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category,
    priority: row.priority,
    audience: row.audience,
    targetClassId: row.targetClassId,
    targetClassIds,
    targetDepartmentId: row.targetDepartmentId,
    targetClassDepartmentId: row.targetClass?.departmentId ?? targetClassDepartmentIds[0] ?? null,
    targetClassDepartmentIds,
    isPinned: row.isPinned,
    publishedAt: row.publishedAt,
    editedAt: row.editedAt,
    deletedAt: row.deletedAt,
    deletedByUserId: row.deletedByUserId,
    eventTitle: row.eventTitle,
    registrationUrl: row.registrationUrl,
    registrationDeadline: row.registrationDeadline,
    eventStart: row.eventStart,
    eventEnd: row.eventEnd,
    venue: row.venue,
    authorUserId: row.authorUserId,
    authorFacultyId: row.authorFacultyId,
    authorName: row.authorUser.fullName,
    isReadByCaller: (row.reads?.length ?? 0) > 0,
    images: row.images.map((img) => ({
      id: img.id,
      fileId: img.fileId,
      width: img.width,
      height: img.height,
      altText: img.altText,
      sortOrder: img.sortOrder,
      originalName: img.file.originalName,
      detectedMimeType: img.file.detectedMimeType,
      sizeBytes: img.file.sizeBytes,
    })),
    attachments: row.attachments.map((att) => ({
      id: att.id,
      fileId: att.fileId,
      sortOrder: att.sortOrder,
      originalName: att.file.originalName,
      detectedMimeType: att.file.detectedMimeType,
      sizeBytes: att.file.sizeBytes,
    })),
  };
}
