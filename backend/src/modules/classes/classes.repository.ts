import { Prisma, type PrismaClient } from '@prisma/client';

import { ConflictError, NotFoundError } from '../../errors/AppError';
import {
  acquireSortedAdvisoryXactLocks,
  classLifecycleLockKey,
} from '../../lib/pgAdvisoryLock';
import { type DeletedEntityResult, throwIfReferenced } from '../../lib/safeDeleteGuard';
import {
  buildClassDependenciesSummary,
  type ClassDependenciesSummary,
  countClassDependenciesInTx,
  dependencyBlockersFromCounts,
} from './classes.dependencies';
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

export interface ClassUpdateAuditMeta {
  readonly actorUserId: string;
  readonly requestId?: string;
}

export interface ClassesRepository {
  list(filter?: {
    readonly departmentIds?: readonly string[];
  }): Promise<readonly ClassSectionRecord[]>;
  findById(id: string): Promise<ClassSectionRecord | null>;
  getDependencies?(id: string): Promise<ClassDependenciesSummary | null>;
  create(input: CreateClassInput): Promise<ClassSectionRecord>;
  update(
    id: string,
    input: UpdateClassInput,
    audit?: ClassUpdateAuditMeta
  ): Promise<ClassSectionRecord>;
  remove(params: {
    readonly actorUserId: string;
    readonly id: string;
    readonly requestId?: string;
  }): Promise<DeletedEntityResult>;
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

    async getDependencies(id) {
      return prisma.$transaction(async (tx) => {
        const existing = await tx.classSection.findUnique({ where: { id }, select: classSelect });
        if (!existing) return null;
        const breakdown = await countClassDependenciesInTx(tx, existing.id);
        return buildClassDependenciesSummary(existing, breakdown);
      });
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

    async update(id, input, audit) {
      const preflight = await prisma.classSection.findUnique({
        where: { id },
        select: { departmentId: true },
      });
      if (!preflight) throw new NotFoundError('Class not found');

      try {
        return await prisma.$transaction(async (tx) => {
          await acquireSortedAdvisoryXactLocks(tx, [
            classLifecycleLockKey(id),
            `class:dept-code:${preflight.departmentId}`,
          ]);
          const existing = await tx.classSection.findUnique({ where: { id }, select: classSelect });
          if (!existing) throw new NotFoundError('Class not found');

          if (input.code !== undefined && input.code !== existing.code) {
            const duplicate = await tx.classSection.findFirst({
              where: {
                departmentId: existing.departmentId,
                code: input.code,
                id: { not: existing.id },
              },
              select: { id: true },
            });
            if (duplicate) {
              throw new ConflictError(`Class ${input.code} already exists in department`);
            }
          }

          const updated = await tx.classSection.update({
            where: { id },
            data: {
              ...(input.code !== undefined ? { code: input.code } : {}),
              ...(input.name !== undefined ? { name: input.name } : {}),
              ...(input.academicBatch !== undefined
                ? { academicBatch: input.academicBatch }
                : {}),
              ...(input.semester !== undefined ? { semester: input.semester } : {}),
              ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
            },
            select: classSelect,
          });

          const codeChanged = input.code !== undefined && input.code !== existing.code;
          await tx.authAuditLog.create({
            data: {
              actorUserId: audit?.actorUserId ?? null,
              action: codeChanged ? 'CLASS_CODE_UPDATED' : 'CLASS_UPDATED',
              targetType: 'ClassSection',
              targetId: existing.id,
              requestId: audit?.requestId ?? null,
              metadata: {
                departmentId: existing.departmentId,
                departmentCode: existing.department.code,
                previous: {
                  code: existing.code,
                  name: existing.name,
                  academicBatch: existing.academicBatch,
                  semester: existing.semester,
                  isActive: existing.isActive,
                },
                updated: {
                  code: updated.code,
                  name: updated.name,
                  academicBatch: updated.academicBatch,
                  semester: updated.semester,
                  isActive: updated.isActive,
                },
              },
            },
          });

          return mapRow(updated);
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new ConflictError(`Class ${input.code ?? ''} already exists in department`.trim());
        }
        throw err;
      }
    },

    async remove(params) {
      return prisma.$transaction(async (tx) => {
        await acquireSortedAdvisoryXactLocks(tx, [classLifecycleLockKey(params.id)]);
        await tx.$queryRaw`SELECT id FROM "classes" WHERE id = ${params.id}::uuid FOR UPDATE`;

        const existing = await tx.classSection.findUnique({
          where: { id: params.id },
          select: classSelect,
        });
        if (!existing) throw new NotFoundError('Class not found');

        const breakdown = await countClassDependenciesInTx(tx, existing.id);
        throwIfReferenced(
          'class',
          existing.code,
          existing.name,
          dependencyBlockersFromCounts(breakdown)
        );

        await tx.classSection.delete({ where: { id: existing.id } });
        await tx.authAuditLog.create({
          data: {
            actorUserId: params.actorUserId,
            action: 'CLASS_DELETED',
            targetType: 'ClassSection',
            targetId: existing.id,
            requestId: params.requestId ?? null,
            metadata: {
              departmentId: existing.departmentId,
              departmentCode: existing.department.code,
              code: existing.code,
              name: existing.name,
            },
          },
        });
        return { deletedId: existing.id, code: existing.code, name: existing.name };
      });
    },
  };
}
