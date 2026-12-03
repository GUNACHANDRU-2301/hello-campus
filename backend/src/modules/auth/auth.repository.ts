import type { Prisma, PrismaClient } from '@prisma/client';

import type {
  RefreshTokenRecord,
  RoleAssignmentSummary,
  UserWithPasswordRecord,
} from './auth.types';

const userWithRolesInclude = {
  roleAssignments: {
    include: {
      role: {
        include: {
          permissions: {
            include: { permission: true },
          },
        },
      },
    },
  },
  studentProfile: {
    select: {
      rollNumber: true,
      department: { select: { name: true } },
      classSection: { select: { name: true } },
    },
  },
  facultyProfile: {
    select: {
      staffId: true,
      departments: {
        orderBy: { isPrimary: 'desc' },
        select: { department: { select: { name: true } } },
      },
    },
  },
} satisfies Prisma.UserInclude;

type DbUserWithRoles = Prisma.UserGetPayload<{ include: typeof userWithRolesInclude }>;

function mapUserRecord(row: DbUserWithRoles): UserWithPasswordRecord {
  const roleSet = new Set<string>();
  const permSet = new Set<string>();
  const assignments: RoleAssignmentSummary[] = [];

  for (const item of row.roleAssignments) {
    roleSet.add(item.role.code);
    assignments.push({
      roleCode: item.role.code,
      displayName: item.role.displayName,
      scopeType: item.scopeType,
      scopeId: item.scopeId,
      isWebOnly: item.role.isWebOnly,
    });
    for (const rp of item.role.permissions) {
      permSet.add(rp.permission.code);
    }
  }

  const department =
    row.studentProfile?.department.name ??
    row.facultyProfile?.departments[0]?.department.name ??
    undefined;
  const classOrSection = row.studentProfile?.classSection.name ?? undefined;
  const rollOrStaffId = row.studentProfile?.rollNumber ?? row.facultyProfile?.staffId ?? undefined;

  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    ...(department ? { department } : {}),
    ...(classOrSection ? { classOrSection } : {}),
    ...(rollOrStaffId ? { rollOrStaffId } : {}),
    passwordHash: row.passwordHash,
    isActive: row.isActive,
    tokenVersion: row.tokenVersion,
    mustRotatePassword: row.mustRotatePassword,
    roles: [...roleSet],
    permissions: [...permSet],
    assignments,
  };
}

export interface CreateRefreshTokenData {
  readonly id: string;
  readonly userId: string;
  readonly familyId: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly deviceLabel?: string | null;
}

export interface AuditLogData {
  readonly actorUserId?: string | null;
  readonly action: string;
  readonly targetType?: string;
  readonly targetId?: string;
  readonly requestId?: string;
  readonly metadata?: Prisma.InputJsonValue;
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<UserWithPasswordRecord | null>;
  findUserById(userId: string): Promise<UserWithPasswordRecord | null>;
  updateLastLogin(userId: string): Promise<void>;
  createRefreshToken(data: CreateRefreshTokenData): Promise<RefreshTokenRecord>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  rotateRefreshToken(oldTokenId: string, nextToken: CreateRefreshTokenData): Promise<void>;
  revokeTokenById(tokenId: string): Promise<void>;
  revokeTokenFamily(familyId: string): Promise<void>;
  revokeAllUserSessionsAndUpdatePassword(userId: string, newPasswordHash: string): Promise<void>;
  revokeAllUserTokens(userId: string): Promise<void>;
  recordAudit(data: AuditLogData): Promise<void>;
}

/** Prisma repository for identity lookup, SHA-256 refresh token rotation, and audit logs. */
export function createAuthRepository(prisma: PrismaClient): AuthRepository {
  return {
    async findUserByEmail(email) {
      const row = await prisma.user.findUnique({
        where: { email: email.trim().toLowerCase() },
        include: userWithRolesInclude,
      });
      return row ? mapUserRecord(row) : null;
    },

    async findUserById(userId) {
      const row = await prisma.user.findUnique({
        where: { id: userId },
        include: userWithRolesInclude,
      });
      return row ? mapUserRecord(row) : null;
    },

    async updateLastLogin(userId) {
      await prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
    },

    async createRefreshToken(data) {
      return prisma.refreshToken.create({
        data: {
          id: data.id,
          userId: data.userId,
          familyId: data.familyId,
          tokenHash: data.tokenHash,
          expiresAt: data.expiresAt,
          deviceLabel: data.deviceLabel ?? null,
        },
      });
    },

    async findRefreshTokenByHash(tokenHash) {
      return prisma.refreshToken.findUnique({ where: { tokenHash } });
    },

    async rotateRefreshToken(oldTokenId, nextToken) {
      await prisma.$transaction([
        prisma.refreshToken.create({
          data: {
            id: nextToken.id,
            userId: nextToken.userId,
            familyId: nextToken.familyId,
            tokenHash: nextToken.tokenHash,
            expiresAt: nextToken.expiresAt,
            deviceLabel: nextToken.deviceLabel ?? null,
          },
        }),
        prisma.refreshToken.update({
          where: { id: oldTokenId },
          data: { revokedAt: new Date(), replacedById: nextToken.id },
        }),
      ]);
    },

    async revokeTokenById(tokenId) {
      await prisma.refreshToken.updateMany({
        where: { id: tokenId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    },

    async revokeTokenFamily(familyId) {
      await prisma.refreshToken.updateMany({
        where: { familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    },

    async revokeAllUserSessionsAndUpdatePassword(userId, newPasswordHash) {
      await prisma.$transaction([
        prisma.user.update({
          where: { id: userId },
          data: {
            passwordHash: newPasswordHash,
            mustRotatePassword: false,
            tokenVersion: { increment: 1 },
          },
        }),
        prisma.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
      ]);
    },

    async revokeAllUserTokens(userId) {
      await prisma.$transaction([
        prisma.user.update({
          where: { id: userId },
          data: { tokenVersion: { increment: 1 } },
        }),
        prisma.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
      ]);
    },

    async recordAudit(data) {
      await prisma.authAuditLog.create({
        data: {
          actorUserId: data.actorUserId ?? null,
          action: data.action,
          targetType: data.targetType ?? null,
          targetId: data.targetId ?? null,
          requestId: data.requestId ?? null,
          metadata: data.metadata,
        },
      });
    },
  };
}
