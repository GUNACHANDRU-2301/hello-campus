import type { PrismaClient } from '@prisma/client';

import { ConflictError, NotFoundError } from '../../errors/AppError';
import { type DeletedEntityResult, throwIfReferenced } from '../../lib/safeDeleteGuard';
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

    async remove(params) {
      return prisma.$transaction(async (tx) => {
        const existing = await tx.classSection.findUnique({
          where: { id: params.id },
          select: classSelect,
        });
        if (!existing) throw new NotFoundError('Class not found');

        const [
          students,
          timetableConfigCount,
          timetables,
          slots,
          facultyLinks,
          attendance,
          assignments,
          materials,
          announcements,
          timetableAudits,
        ] = await Promise.all([
          tx.studentProfile.count({ where: { classId: existing.id } }),
          tx.timetableConfig.count({ where: { classId: existing.id } }),
          tx.timetable.findMany({ where: { classId: existing.id }, select: { id: true } }),
          tx.timetableSlot.count({ where: { timetable: { classId: existing.id } } }),
          tx.timetableSlotFaculty.count({
            where: { slot: { timetable: { classId: existing.id } } },
          }),
          tx.attendanceSession.findMany({ where: { classId: existing.id }, select: { id: true } }),
          tx.assignment.findMany({ where: { classId: existing.id }, select: { id: true } }),
          tx.learningMaterial.count({ where: { classId: existing.id } }),
          tx.announcement.findMany({
            where: { targetClassId: existing.id },
            select: { id: true },
          }),
          tx.timetableAuditLog.count({ where: { classId: existing.id } }),
        ]);

        const notifTargetIds = [
          existing.id,
          ...timetables.map((t) => t.id),
          ...attendance.map((a) => a.id),
          ...assignments.map((a) => a.id),
          ...announcements.map((a) => a.id),
        ];
        const notifications = await tx.notification.count({
          where: { targetId: { in: notifTargetIds } },
        });

        throwIfReferenced('class', existing.code, existing.name, [
          { label: 'student', count: students },
          { label: 'timetable', count: timetables.length },
          { label: 'timetable config', count: timetableConfigCount },
          { label: 'slot', count: slots },
          { label: 'faculty link', count: facultyLinks },
          { label: 'attendance session', count: attendance.length },
          { label: 'assignment', count: assignments.length },
          { label: 'material', count: materials },
          { label: 'announcement', count: announcements.length },
          { label: 'notification', count: notifications },
          ...(timetables.length === 0 && timetableConfigCount === 0
            ? [{ label: 'timetable audit log', count: timetableAudits }]
            : []),
        ]);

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
