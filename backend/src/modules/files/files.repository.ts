import { type PrismaClient, TimetableStatus } from '@prisma/client';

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
  readonly announcementImage: {
    readonly announcementId: string;
    readonly audience: 'CLASS' | 'DEPARTMENT' | 'ALL';
    readonly publishedAt: Date;
    readonly deletedAt: Date | null;
    readonly targetClassId: string | null;
    readonly targetDepartmentId: string | null;
    readonly targetClassDepartmentId: string | null;
    readonly authorUserId: string;
  } | null;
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
          announcementImage: {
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
                },
              },
            },
          },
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
        announcementImage: row.announcementImage
          ? {
              announcementId: row.announcementImage.announcementId,
              audience: row.announcementImage.announcement.audience,
              publishedAt: row.announcementImage.announcement.publishedAt,
              deletedAt: row.announcementImage.announcement.deletedAt,
              targetClassId: row.announcementImage.announcement.targetClassId,
              targetDepartmentId: row.announcementImage.announcement.targetDepartmentId,
              targetClassDepartmentId:
                row.announcementImage.announcement.targetClass?.departmentId ?? null,
              authorUserId: row.announcementImage.announcement.authorUserId,
            }
          : null,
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
