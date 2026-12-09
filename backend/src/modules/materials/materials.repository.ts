import type { PrismaClient } from '@prisma/client';

import { formatFileSizeLabel, mapExtensionToMaterialFileType } from '../files/fileSniffer';
import type { CreateMaterialTxInput, FacultyCourseTarget, MaterialDto } from './materials.types';

export interface MaterialsRepository {
  findStudentClassId(userId: string): Promise<string | null>;
  findFacultyProfileId(userId: string): Promise<string | null>;
  findFacultyTeachingTargets(
    facultyId: string,
    courseCode: string,
    classId?: string
  ): Promise<readonly FacultyCourseTarget[]>;
  listForClass(classId: string, courseCode?: string): Promise<readonly MaterialDto[]>;
  listForFaculty(facultyId: string, courseCode?: string): Promise<readonly MaterialDto[]>;
  listForDepartments(
    departmentIds: readonly string[] | null,
    courseCode?: string
  ): Promise<readonly MaterialDto[]>;
  createInTransaction(input: CreateMaterialTxInput): Promise<MaterialDto>;
}

function mapMaterialRow(row: {
  id: string;
  classId: string;
  courseCode: string;
  courseTitle: string;
  title: string;
  fileType: string;
  fileId: string;
  createdAt: Date;
  file: { originalName: string; extension: string; sizeBytes: number };
}): MaterialDto {
  const ft = mapExtensionToMaterialFileType(row.file.extension);
  return {
    id: row.id,
    classId: row.classId,
    courseCode: row.courseCode,
    courseTitle: row.courseTitle,
    title: row.title,
    fileType:
      row.fileType === 'pdf' ||
      row.fileType === 'slides' ||
      row.fileType === 'doc' ||
      row.fileType === 'sheet'
        ? row.fileType
        : ft,
    sizeLabel: formatFileSizeLabel(row.file.sizeBytes),
    uploadedAtIso: row.createdAt.toISOString(),
    downloadUrl: `/api/v1/files/${row.fileId}/download`,
    fileName: row.file.originalName,
  };
}

/** Shared query finding all published class-course targets taught by a faculty member. */
export async function findPublishedTeachingTargetsForFaculty(
  prisma: PrismaClient,
  facultyId: string,
  courseCode: string,
  classId?: string
): Promise<readonly FacultyCourseTarget[]> {
  const normalized = courseCode.trim().toUpperCase();
  const slots = await prisma.timetableSlot.findMany({
    where: {
      slotType: { not: 'FREE' },
      facultyLinks: { some: { facultyId } },
      timetable: {
        status: 'PUBLISHED',
        ...(classId ? { classId } : {}),
      },
    },
    select: {
      courseCode: true,
      courseTitle: true,
      timetable: {
        select: {
          classId: true,
          classSection: { select: { code: true, departmentId: true } },
        },
      },
    },
  });

  const byClass = new Map<string, FacultyCourseTarget>();
  for (const slot of slots) {
    const slotKey = slot.courseCode.trim() || slot.courseTitle.trim();
    if (
      slotKey.toUpperCase() !== normalized &&
      slot.courseTitle.trim().toUpperCase() !== normalized
    ) {
      continue;
    }
    byClass.set(slot.timetable.classId, {
      facultyId,
      classId: slot.timetable.classId,
      classCode: slot.timetable.classSection.code,
      departmentId: slot.timetable.classSection.departmentId,
      courseCode: slot.courseCode.trim() || slot.courseTitle.trim().slice(0, 32),
      courseTitle: slot.courseTitle,
    });
  }
  return [...byClass.values()];
}

/** Prisma repository backing learning materials metadata and transactional uploads. */
export function createMaterialsRepository(prisma: PrismaClient): MaterialsRepository {
  return {
    async findStudentClassId(userId) {
      const s = await prisma.studentProfile.findUnique({
        where: { userId },
        select: { classId: true },
      });
      return s?.classId ?? null;
    },

    async findFacultyProfileId(userId) {
      const f = await prisma.facultyProfile.findUnique({
        where: { userId },
        select: { id: true },
      });
      return f?.id ?? null;
    },

    findFacultyTeachingTargets(facultyId, courseCode, classId) {
      return findPublishedTeachingTargetsForFaculty(prisma, facultyId, courseCode, classId);
    },

    async listForClass(classId, courseCode) {
      const rows = await prisma.learningMaterial.findMany({
        where: {
          classId,
          ...(courseCode ? { courseCode: { equals: courseCode, mode: 'insensitive' } } : {}),
        },
        include: { file: { select: { originalName: true, extension: true, sizeBytes: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map(mapMaterialRow);
    },

    async listForFaculty(facultyId, courseCode) {
      const rows = await prisma.learningMaterial.findMany({
        where: {
          facultyId,
          ...(courseCode ? { courseCode: { equals: courseCode, mode: 'insensitive' } } : {}),
        },
        include: { file: { select: { originalName: true, extension: true, sizeBytes: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map(mapMaterialRow);
    },

    async listForDepartments(departmentIds, courseCode) {
      const rows = await prisma.learningMaterial.findMany({
        where: {
          ...(departmentIds ? { classSection: { departmentId: { in: [...departmentIds] } } } : {}),
          ...(courseCode ? { courseCode: { equals: courseCode, mode: 'insensitive' } } : {}),
        },
        include: { file: { select: { originalName: true, extension: true, sizeBytes: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map(mapMaterialRow);
    },

    createInTransaction(input) {
      return prisma.$transaction(async (tx) => {
        const stored = await tx.storedFile.create({
          data: {
            storageProvider: input.storageProvider,
            storageKey: input.storageKey,
            originalName: input.originalName,
            detectedMimeType: input.detectedMimeType,
            extension: input.extension,
            sizeBytes: input.sizeBytes,
            sha256: input.sha256,
            uploadedByUserId: input.actorUserId,
          },
        });

        const material = await tx.learningMaterial.create({
          data: {
            classId: input.classId,
            facultyId: input.facultyId,
            courseCode: input.courseCode,
            courseTitle: input.courseTitle,
            title: input.title,
            fileType: input.fileType,
            fileId: stored.id,
          },
          include: { file: { select: { originalName: true, extension: true, sizeBytes: true } } },
        });

        await tx.academicContentAuditLog.create({
          data: {
            entityType: 'LEARNING_MATERIAL',
            entityId: material.id,
            classId: input.classId,
            actorUserId: input.actorUserId,
            action: 'MATERIAL_UPLOADED',
            summary: `Uploaded "${input.title}" for ${input.courseCode}`,
            metadata: {
              courseCode: input.courseCode,
              fileId: stored.id,
              sizeBytes: input.sizeBytes,
            },
          },
        });

        return mapMaterialRow(material);
      });
    },
  };
}
