import { type PrismaClient, TimetableStatus } from '@prisma/client';

export interface AnnouncementFileAccessContext {
  readonly announcementId: string;
  readonly audience: 'CLASS' | 'DEPARTMENT' | 'ALL';
  readonly publishedAt: Date;
  readonly deletedAt: Date | null;
  readonly targetClassId: string | null;
  readonly targetClassIds?: readonly string[];
  readonly targetDepartmentId: string | null;
  readonly targetClassDepartmentId: string | null;
  readonly targetClassDepartmentIds?: readonly string[];
  readonly authorUserId: string;
}

export interface StoredFileAccessRecord {
  readonly id: string;
  readonly storageKey: string;
  readonly originalName: string;
  readonly detectedMimeType: string;
  readonly sizeBytes: number;
  readonly uploadedByUserId: string | null;
  readonly learningMaterial: {
    readonly classId: string;
    readonly departmentId: string;
    readonly facultyId: string;
  } | null;
  readonly assignmentBrief: {
    readonly classId: string;
    readonly departmentId: string;
    readonly facultyId: string;
  } | null;
  readonly assignmentSubmission: {
    readonly studentUserId: string;
    readonly classId: string;
    readonly departmentId: string;
    readonly facultyId: string;
  } | null;
  readonly announcementImage: AnnouncementFileAccessContext | null;
  readonly announcementAttachment: AnnouncementFileAccessContext | null;
}

const ANNOUNCEMENT_FILE_SELECT = {
  select: {
    announcementId: true,
    announcement: {
      select: {
        audience: true,
        publishedAt: true,
        deletedAt: true,
        targetClassId: true,
        targetDepartmentId: true,
        authorUserId: true,
        targetClass: { select: { departmentId: true } },
        targetClasses: {
          select: { classId: true, classSection: { select: { departmentId: true } } },
        },
      },
    },
  },
} as const;

function mapAnnouncementFileContext(
  link: {
    announcementId: string;
    announcement: {
      audience: 'CLASS' | 'DEPARTMENT' | 'ALL';
      publishedAt: Date;
      deletedAt: Date | null;
      targetClassId: string | null;
      targetDepartmentId: string | null;
      authorUserId: string;
      targetClass: { departmentId: string } | null;
      targetClasses: { classId: string; classSection: { departmentId: string } }[];
    };
  } | null
): AnnouncementFileAccessContext | null {
  if (!link) return null;
  const ann = link.announcement;
  const targetClassIds = [
    ...new Set([
      ...(ann.targetClassId ? [ann.targetClassId] : []),
      ...ann.targetClasses.map((t) => t.classId),
    ]),
  ];
  const targetClassDepartmentIds = [
    ...new Set([
      ...(ann.targetClass?.departmentId ? [ann.targetClass.departmentId] : []),
      ...ann.targetClasses.map((t) => t.classSection.departmentId),
    ]),
  ];
  return {
    announcementId: link.announcementId,
    audience: ann.audience,
    publishedAt: ann.publishedAt,
    deletedAt: ann.deletedAt,
    targetClassId: ann.targetClassId,
    targetClassIds,
    targetDepartmentId: ann.targetDepartmentId,
    targetClassDepartmentId: ann.targetClass?.departmentId ?? targetClassDepartmentIds[0] ?? null,
    targetClassDepartmentIds,
    authorUserId: ann.authorUserId,
  };
}

export interface FilesRepository {
  findFileAccessContext(fileId: string): Promise<StoredFileAccessRecord | null>;
  findStudentClassId(userId: string): Promise<string | null>;
  findStudentContext(
    userId: string
  ): Promise<{ readonly classId: string; readonly departmentId: string } | null>;
  findFacultyProfileId(userId: string): Promise<string | null>;
  findFacultyDepartmentIds(userId: string): Promise<readonly string[]>;
  facultyTeachesClass(facultyId: string, classId: string): Promise<boolean>;
}

/** Prisma repository resolving file metadata and authorization context without public URLs. */
export function createFilesRepository(prisma: PrismaClient): FilesRepository {
  return {
    async findFileAccessContext(fileId) {
      const row = await prisma.storedFile.findUnique({
        where: { id: fileId },
        include: {
          learningMaterial: {
            select: {
              classId: true,
              facultyId: true,
              classSection: { select: { departmentId: true } },
            },
          },
          assignmentBrief: {
            select: {
              classId: true,
              facultyId: true,
              classSection: { select: { departmentId: true } },
            },
          },
          assignmentSubmission: {
            select: {
              student: { select: { userId: true } },
              assignment: {
                select: {
                  classId: true,
                  facultyId: true,
                  classSection: { select: { departmentId: true } },
                },
              },
            },
          },
          announcementImage: ANNOUNCEMENT_FILE_SELECT,
          announcementAttachment: ANNOUNCEMENT_FILE_SELECT,
        },
      });
      if (!row) return null;

      return {
        id: row.id,
        storageKey: row.storageKey,
        originalName: row.originalName,
        detectedMimeType: row.detectedMimeType,
        sizeBytes: row.sizeBytes,
        uploadedByUserId: row.uploadedByUserId,
        learningMaterial: row.learningMaterial
          ? {
              classId: row.learningMaterial.classId,
              departmentId: row.learningMaterial.classSection.departmentId,
              facultyId: row.learningMaterial.facultyId,
            }
          : null,
        assignmentBrief: row.assignmentBrief
          ? {
              classId: row.assignmentBrief.classId,
              departmentId: row.assignmentBrief.classSection.departmentId,
              facultyId: row.assignmentBrief.facultyId,
            }
          : null,
        assignmentSubmission: row.assignmentSubmission
          ? {
              studentUserId: row.assignmentSubmission.student.userId,
              classId: row.assignmentSubmission.assignment.classId,
              departmentId: row.assignmentSubmission.assignment.classSection.departmentId,
              facultyId: row.assignmentSubmission.assignment.facultyId,
            }
          : null,
        announcementImage: mapAnnouncementFileContext(row.announcementImage),
        announcementAttachment: mapAnnouncementFileContext(row.announcementAttachment),
      };
    },

    async findStudentClassId(userId) {
      const student = await prisma.studentProfile.findUnique({
        where: { userId },
        select: { classId: true },
      });
      return student?.classId ?? null;
    },

    findStudentContext(userId) {
      return prisma.studentProfile.findUnique({
        where: { userId },
        select: { classId: true, departmentId: true },
      });
    },

    async findFacultyProfileId(userId) {
      const faculty = await prisma.facultyProfile.findUnique({
        where: { userId },
        select: { id: true },
      });
      return faculty?.id ?? null;
    },

    async findFacultyDepartmentIds(userId) {
      const faculty = await prisma.facultyProfile.findUnique({
        where: { userId },
        select: { departments: { select: { departmentId: true } } },
      });
      return faculty ? faculty.departments.map((d) => d.departmentId) : [];
    },

    async facultyTeachesClass(facultyId, classId) {
      const count = await prisma.timetableSlot.count({
        where: {
          timetable: { classId, status: TimetableStatus.PUBLISHED },
          facultyLinks: { some: { facultyId } },
        },
      });
      return count > 0;
    },
  };
}
