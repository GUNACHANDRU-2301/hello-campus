import type { PrismaClient } from '@prisma/client';

import { ConflictError, NotFoundError, ValidationError } from '../../errors/AppError';
import type { RoleAssignmentSummary } from '../auth/auth.types';
import type { AssignRoleInput, CreateRoleInput } from './roles.schema';

export interface RoleSummary {
  readonly id: string;
  readonly code: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly isSystem: boolean;
  readonly isWebOnly: boolean;
  readonly permissions: readonly string[];
}

export interface TargetUserRoleContext {
  readonly roles: readonly string[];
  readonly isWebOnlyAdmin: boolean;
}

export interface RolesRepository {
  listRoles(): Promise<readonly RoleSummary[]>;
  getTargetUserRoles(userId: string): Promise<TargetUserRoleContext | null>;
  createRole(input: CreateRoleInput): Promise<RoleSummary>;
  assignRoleToUser(actorUserId: string, input: AssignRoleInput): Promise<RoleAssignmentSummary>;
}

/** Prisma repository for extensible role catalog and scoped user role assignments. */
export function createRolesRepository(prisma: PrismaClient): RolesRepository {
  return {
    async listRoles() {
      const rows = await prisma.role.findMany({
        orderBy: [{ isSystem: 'desc' }, { code: 'asc' }],
        include: { permissions: { include: { permission: true } } },
      });
      return rows.map((row) => ({
        id: row.id,
        code: row.code,
        displayName: row.displayName,
        description: row.description,
        isSystem: row.isSystem,
        isWebOnly: row.isWebOnly,
        permissions: row.permissions.map((p) => p.permission.code),
      }));
    },

    async getTargetUserRoles(userId) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          roleAssignments: {
            select: { role: { select: { code: true, isWebOnly: true } } },
          },
        },
      });
      if (!user) return null;
      return {
        roles: [...new Set(user.roleAssignments.map((a) => a.role.code))],
        isWebOnlyAdmin: user.roleAssignments.some((a) => a.role.isWebOnly),
      };
    },

    async createRole(input) {
      const existing = await prisma.role.findUnique({ where: { code: input.code } });
      if (existing) {
        throw new ConflictError(`Role ${input.code} already exists`);
      }

      const uniquePermCodes = [...new Set(input.permissionCodes)];
      const perms = await prisma.permission.findMany({
        where: { code: { in: uniquePermCodes } },
      });
      if (perms.length !== uniquePermCodes.length) {
        throw new ValidationError('One or more permissionCodes do not exist');
      }

      const created = await prisma.role.create({
        data: {
          code: input.code,
          displayName: input.displayName,
          description: input.description ?? null,
          isSystem: false,
          isWebOnly: input.isWebOnly,
          permissions: {
            create: perms.map((p) => ({ permissionId: p.id })),
          },
        },
        include: { permissions: { include: { permission: true } } },
      });

      return {
        id: created.id,
        code: created.code,
        displayName: created.displayName,
        description: created.description,
        isSystem: created.isSystem,
        isWebOnly: created.isWebOnly,
        permissions: created.permissions.map((p) => p.permission.code),
      };
    },

    async assignRoleToUser(actorUserId, input) {
      const targetUser = await prisma.user.findUnique({ where: { id: input.targetUserId } });
      if (!targetUser) {
        throw new NotFoundError('Target user was not found');
      }
      const role = await prisma.role.findUnique({ where: { code: input.roleCode } });
      if (!role) {
        throw new NotFoundError(`Role ${input.roleCode} was not found`);
      }

      const assignment = await prisma.userRoleAssignment.upsert({
        where: {
          userId_roleId_scopeType_scopeId: {
            userId: targetUser.id,
            roleId: role.id,
            scopeType: input.scopeType,
            scopeId: input.scopeId,
          },
        },
        update: { assignedByUserId: actorUserId },
        create: {
          userId: targetUser.id,
          roleId: role.id,
          scopeType: input.scopeType,
          scopeId: input.scopeId,
          assignedByUserId: actorUserId,
        },
      });

      await prisma.authAuditLog.create({
        data: {
          actorUserId,
          action: 'ROLE_ASSIGNED',
          targetType: 'User',
          targetId: targetUser.id,
          metadata: { roleCode: role.code, scopeType: input.scopeType, scopeId: input.scopeId },
        },
      });

      return {
        roleCode: role.code,
        displayName: role.displayName,
        scopeType: assignment.scopeType,
        scopeId: assignment.scopeId,
        isWebOnly: role.isWebOnly,
      };
    },
  };
}
