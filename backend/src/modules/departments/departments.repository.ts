import type { PrismaClient } from '@prisma/client';

import { ConflictError, NotFoundError } from '../../errors/AppError';
import { type DeletedEntityResult, throwIfReferenced } from '../../lib/safeDeleteGuard';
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
  remove(params: {
    readonly actorUserId: string;
    readonly id: string;
    readonly requestId?: string;
  }): Promise<DeletedEntityResult>;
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

    async remove(params) {
      return prisma.$transaction(async (tx) => {
        const existing = await tx.department.findUnique({
          where: { id: params.id },
          select: { id: true, code: true, name: true },
        });
        if (!existing) throw new NotFoundError('Department not found');

        const [classRows, students, facultyLinks, calendarDays, roleAssignments] =
          await Promise.all([
            tx.classSection.findMany({
              where: { departmentId: existing.id },
              select: { id: true },
            }),
            tx.studentProfile.count({ where: { departmentId: existing.id } }),
            tx.facultyDepartment.count({ where: { departmentId: existing.id } }),
            tx.academicCalendarDay.count({ where: { departmentId: existing.id } }),
            tx.userRoleAssignment.count({
              where: { scopeType: 'DEPARTMENT', scopeId: existing.id },
            }),
          ]);
        const classIds = classRows.map((c) => c.id);
        const [
          timetables,
          timetableConfigCount,
          slots,
          attendance,
          assignments,
          materials,
          announcements,
        ] = await Promise.all([
          classIds.length
            ? tx.timetable.findMany({ where: { classId: { in: classIds } }, select: { id: true } })
            : Promise.resolve([]),
          classIds.length
            ? tx.timetableConfig.count({ where: { classId: { in: classIds } } })
            : Promise.resolve(0),
          classIds.length
            ? tx.timetableSlot.count({ where: { timetable: { classId: { in: classIds } } } })
            : Promise.resolve(0),
          classIds.length
            ? tx.attendanceSession.findMany({
                where: { classId: { in: classIds } },
                select: { id: true },
              })
            : Promise.resolve([]),
          classIds.length
            ? tx.assignment.findMany({ where: { classId: { in: classIds } }, select: { id: true } })
            : Promise.resolve([]),
          classIds.length
            ? tx.learningMaterial.count({ where: { classId: { in: classIds } } })
            : Promise.resolve(0),
          tx.announcement.findMany({
            where: {
              OR: [
                { targetDepartmentId: existing.id },
                ...(classIds.length ? [{ targetClassId: { in: classIds } }] : []),
              ],
            },
            select: { id: true },
          }),
        ]);

        const notifTargetIds = [
          existing.id,
          ...classIds,
          ...timetables.map((t) => t.id),
          ...attendance.map((a) => a.id),
          ...assignments.map((a) => a.id),
          ...announcements.map((a) => a.id),
        ];
        const notifications = await tx.notification.count({
          where: { targetId: { in: notifTargetIds } },
        });

        throwIfReferenced('department', existing.code, existing.name, [
          { label: 'class', pluralLabel: 'classes', count: classRows.length },
          { label: 'student', count: students },
          { label: 'faculty link', count: facultyLinks },
          { label: 'timetable', count: timetables.length },
          { label: 'timetable config', count: timetableConfigCount },
          { label: 'slot', count: slots },
          { label: 'attendance session', count: attendance.length },
          { label: 'assignment', count: assignments.length },
          { label: 'material', count: materials },
          { label: 'announcement', count: announcements.length },
          { label: 'notification', count: notifications },
          { label: 'calendar entry', pluralLabel: 'calendar entries', count: calendarDays },
          { label: 'department role assignment', count: roleAssignments },
        ]);

        await tx.department.delete({ where: { id: existing.id } });
        await tx.authAuditLog.create({
          data: {
            actorUserId: params.actorUserId,
            action: 'DEPARTMENT_DELETED',
            targetType: 'Department',
            targetId: existing.id,
            requestId: params.requestId ?? null,
            metadata: { code: existing.code, name: existing.name },
          },
        });
        return { deletedId: existing.id, code: existing.code, name: existing.name };
      });
    },
  };
}
