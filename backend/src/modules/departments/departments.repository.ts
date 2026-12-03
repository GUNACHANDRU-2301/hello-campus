import type { PrismaClient } from '@prisma/client';

import { ConflictError, NotFoundError } from '../../errors/AppError';
import type { CreateDepartmentInput, UpdateDepartmentInput } from './departments.schema';

export interface DepartmentRecord {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly isActive: boolean;
}

export interface DepartmentsRepository {
  list(allowedDepartmentIds?: readonly string[]): Promise<readonly DepartmentRecord[]>;
  findById(id: string): Promise<DepartmentRecord | null>;
  create(input: CreateDepartmentInput): Promise<DepartmentRecord>;
  update(id: string, input: UpdateDepartmentInput): Promise<DepartmentRecord>;
}

/** Prisma repository for academic departments. */
export function createDepartmentsRepository(prisma: PrismaClient): DepartmentsRepository {
  return {
    async list(allowedDepartmentIds) {
      return prisma.department.findMany({
        where: allowedDepartmentIds ? { id: { in: [...allowedDepartmentIds] } } : undefined,
        orderBy: { code: 'asc' },
        select: { id: true, code: true, name: true, isActive: true },
      });
    },

    async findById(id) {
      return prisma.department.findUnique({
        where: { id },
        select: { id: true, code: true, name: true, isActive: true },
      });
    },

    async create(input) {
      const existing = await prisma.department.findUnique({ where: { code: input.code } });
      if (existing) {
        throw new ConflictError(`Department ${input.code} already exists`);
      }
      return prisma.department.create({
        data: { code: input.code, name: input.name },
        select: { id: true, code: true, name: true, isActive: true },
      });
    },

    async update(id, input) {
      const existing = await prisma.department.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Department not found');
      return prisma.department.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        select: { id: true, code: true, name: true, isActive: true },
      });
    },
  };
}
