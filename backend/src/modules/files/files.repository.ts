import type { PrismaClient } from '@prisma/client';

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
}

export interface FilesRepository {
  findFileAccessContext(fileId: string): Promise<StoredFileAccessRecord | null>;
  findStudentClassId(userId: string): Promise<string | null>;
  findFacultyProfileId(userId: string): Promise<string | null>;
}

/** Prisma repository resolving file metadata alongside owning assignment/material authorization context. */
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
      };
    },

    async findStudentClassId(userId) {
      const student = await prisma.studentProfile.findUnique({
        where: { userId },
        select: { classId: true },
      });
      return student?.classId ?? null;
    },

    async findFacultyProfileId(userId) {
      const faculty = await prisma.facultyProfile.findUnique({
        where: { userId },
        select: { id: true },
      });
      return faculty?.id ?? null;
    },
  };
}
