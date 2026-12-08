import type { PrismaClient } from '@prisma/client';

import { ValidationError } from '../../errors/AppError';
import { hashPassword } from '../../lib/crypto';
import { formatDobDdmmyyyy, parseIsoDateOnly } from '../auth/auth.policy';
import type { CreateUserInput } from './users.schema';
import {
  mapUser,
  type ProvisionedUserRecord,
  userSelect,
  validateUserProvisioningInTx,
} from './users.validation';

export type { ProvisionedUserRecord };

export interface UsersRepository {
  list(filter?: {
    readonly departmentIds?: readonly string[];
  }): Promise<readonly ProvisionedUserRecord[]>;
  findById(userId: string): Promise<ProvisionedUserRecord | null>;
  createUser(actorUserId: string, input: CreateUserInput): Promise<ProvisionedUserRecord>;
  unlockAccount(
    actorUserId: string,
    targetUserId: string,
    requestId?: string
  ): Promise<ProvisionedUserRecord>;
  resetPassword(params: {
    readonly actorUserId: string;
    readonly targetUserId: string;
    readonly newPasswordHash: string;
    readonly generated: boolean;
    readonly requestId?: string;
  }): Promise<ProvisionedUserRecord>;
  setActiveState(params: {
    readonly actorUserId: string;
    readonly targetUserId: string;
    readonly isActive: boolean;
    readonly requestId?: string;
  }): Promise<ProvisionedUserRecord>;
}

/** Prisma repository for admin/HOD user, student, and faculty provisioning (no self-signup). */
export function createUsersRepository(prisma: PrismaClient): UsersRepository {
  return {
    async list(filter) {
      const deptIds = filter?.departmentIds ? [...filter.departmentIds] : undefined;
      const rows = await prisma.user.findMany({
        where: deptIds
          ? {
              OR: [
                { studentProfile: { departmentId: { in: deptIds } } },
                { facultyProfile: { departments: { some: { departmentId: { in: deptIds } } } } },
                {
                  roleAssignments: {
                    some: { scopeType: 'DEPARTMENT', scopeId: { in: deptIds } },
                  },
                },
              ],
            }
          : undefined,
        orderBy: { createdAt: 'desc' },
        select: userSelect,
      });
      return rows.map(mapUser);
    },

    async findById(userId) {
      const row = await prisma.user.findUnique({ where: { id: userId }, select: userSelect });
      return row ? mapUser(row) : null;
    },

    async createUser(actorUserId, input) {
      const normalizedEmail = input.email.trim().toLowerCase();
      const normalizedCode =
        input.accountType === 'STUDENT'
          ? input.rollNumber.trim().toUpperCase()
          : input.accountType === 'FACULTY'
            ? input.staffId.trim().toUpperCase()
            : null;

      const parsedDob =
        input.accountType === 'STUDENT' ? parseIsoDateOnly(input.dateOfBirth) : null;
      if (input.accountType === 'STUDENT' && !parsedDob) {
        throw new ValidationError('Valid student dateOfBirth (YYYY-MM-DD) is required');
      }
      const passwordHash = await hashPassword(
        input.accountType === 'STUDENT' ? formatDobDdmmyyyy(parsedDob!) : input.password
      );
      const scopeType =
        input.accountType === 'STUDENT'
          ? 'CLASS'
          : input.accountType === 'DEPARTMENT_ADMIN'
            ? 'DEPARTMENT'
            : 'CAMPUS';
      const scopeId =
        input.accountType === 'STUDENT'
          ? input.classId
          : input.accountType === 'DEPARTMENT_ADMIN'
            ? input.departmentId
            : '';

      const created = await prisma.$transaction(async (tx) => {
        const { roleId } = await validateUserProvisioningInTx(
          tx,
          input,
          normalizedEmail,
          normalizedCode
        );
        const user = await tx.user.create({
          data: {
            email: normalizedEmail,
            fullName: input.fullName,
            passwordHash,
            mustRotatePassword: true,
            roleAssignments: {
              create: {
                roleId,
                scopeType,
                scopeId,
                assignedByUserId: actorUserId,
              },
            },
            ...(input.accountType === 'STUDENT'
              ? {
                  studentProfile: {
                    create: {
                      rollNumber: normalizedCode!,
                      dateOfBirth: parsedDob!,
                      departmentId: input.departmentId,
                      classId: input.classId,
                    },
                  },
                }
              : {}),
            ...(input.accountType === 'FACULTY'
              ? {
                  facultyProfile: {
                    create: {
                      staffId: normalizedCode!,
                      initials: input.initials,
                      designation: input.designation ?? null,
                      departments: {
                        create: [...new Set(input.departmentIds)].map((departmentId, idx) => ({
                          departmentId,
                          isPrimary: idx === 0,
                        })),
                      },
                    },
                  },
                }
              : {}),
          },
          select: userSelect,
        });

        await tx.authAuditLog.create({
          data: {
            actorUserId,
            action: 'USER_PROVISIONED',
            targetType: 'User',
            targetId: user.id,
            metadata: { accountType: input.accountType, scopeType, scopeId },
          },
        });
        return user;
      });

      return mapUser(created);
    },

    async unlockAccount(actorUserId, targetUserId, requestId) {
      const updated = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: targetUserId },
          data: { failedLoginAttempts: 0, lockedUntil: null },
          select: userSelect,
        });
        await tx.authAuditLog.create({
          data: {
            actorUserId,
            action: 'USER_UNLOCKED',
            targetType: 'User',
            targetId: targetUserId,
            requestId: requestId ?? null,
          },
        });
        return user;
      });
      return mapUser(updated);
    },

    async resetPassword({ actorUserId, targetUserId, newPasswordHash, generated, requestId }) {
      const updated = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: targetUserId },
          data: {
            passwordHash: newPasswordHash,
            mustRotatePassword: true,
            tokenVersion: { increment: 1 },
          },
          select: userSelect,
        });
        await tx.refreshToken.updateMany({
          where: { userId: targetUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.authAuditLog.create({
          data: {
            actorUserId,
            action: 'USER_PASSWORD_RESET',
            targetType: 'User',
            targetId: targetUserId,
            requestId: requestId ?? null,
            metadata: { generated },
          },
        });
        return user;
      });
      return mapUser(updated);
    },

    async setActiveState({ actorUserId, targetUserId, isActive, requestId }) {
      const updated = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: targetUserId },
          data: isActive ? { isActive: true } : { isActive: false, tokenVersion: { increment: 1 } },
          select: userSelect,
        });
        if (!isActive) {
          await tx.refreshToken.updateMany({
            where: { userId: targetUserId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
        await tx.authAuditLog.create({
          data: {
            actorUserId,
            action: isActive ? 'USER_REACTIVATED' : 'USER_DEACTIVATED',
            targetType: 'User',
            targetId: targetUserId,
            requestId: requestId ?? null,
          },
        });
        return user;
      });
      return mapUser(updated);
    },
  };
}
