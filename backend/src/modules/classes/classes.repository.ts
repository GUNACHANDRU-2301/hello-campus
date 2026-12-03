import type { PrismaClient } from '@prisma/client';

import { ConflictError, NotFoundError } from '../../errors/AppError';
import type { CreateClassInput, UpdateClassInput } from './classes.schema';

export interface ClassSectionRecord {
  readonly id: string;
  readonly departmentId: string;
  readonly departmentCode: string;
  readonly code: string;
  readonly name: string;
  readonly academicBatch: string;
  readonly semester: number;
  readonly isActive: boolean;
}

export interface ClassesRepository {
  list(filter?: {
    readonly departmentIds?: readonly string[];
  }): Promise<readonly ClassSectionRecord[]>;
  findById(id: string): Promise<ClassSectionRecord | null>;
  create(input: CreateClassInput): Promise<ClassSectionRecord>;
  update(id: string, input: UpdateClassInput): Promise<ClassSectionRecord>;
}

const classSelect = {
  id: true,
  departmentId: true,
  code: true,
  name: true,
  academicBatch: true,
  semester: true,
  isActive: true,
  department: { select: { code: true } },
} as const;

function mapRow(row: {
  id: string;
  departmentId: string;
  code: string;
  name: string;
  academicBatch: string;
  semester: number;
  isActive: boolean;
  department: { code: string };
}): ClassSectionRecord {
  return {
    id: row.id,
    departmentId: row.departmentId,
    departmentCode: row.department.code,
    code: row.code,
    name: row.name,
    academicBatch: row.academicBatch,
    semester: row.semester,
    isActive: row.isActive,
  };
}

/** Prisma repository for classes belonging to academic departments. */
export function createClassesRepository(prisma: PrismaClient): ClassesRepository {
  return {
    async list(filter) {
      const rows = await prisma.classSection.findMany({
        where: filter?.departmentIds
          ? { departmentId: { in: [...filter.departmentIds] } }
          : undefined,
        orderBy: [{ code: 'asc' }],
        select: classSelect,
      });
      return rows.map(mapRow);
    },

    async findById(id) {
      const row = await prisma.classSection.findUnique({ where: { id }, select: classSelect });
      return row ? mapRow(row) : null;
    },

    async create(input) {
      const dept = await prisma.department.findUnique({ where: { id: input.departmentId } });
      if (!dept) throw new NotFoundError('Department not found');

      const existing = await prisma.classSection.findUnique({
        where: { departmentId_code: { departmentId: input.departmentId, code: input.code } },
      });
      if (existing) {
        throw new ConflictError(`Class ${input.code} already exists in department`);
      }

      const created = await prisma.classSection.create({
        data: {
          departmentId: input.departmentId,
          code: input.code,
          name: input.name,
          academicBatch: input.academicBatch,
          semester: input.semester,
        },
        select: classSelect,
      });
      return mapRow(created);
    },

    async update(id, input) {
      const existing = await prisma.classSection.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Class not found');
      const updated = await prisma.classSection.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.academicBatch !== undefined ? { academicBatch: input.academicBatch } : {}),
          ...(input.semester !== undefined ? { semester: input.semester } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        select: classSelect,
      });
      return mapRow(updated);
    },
  };
}
