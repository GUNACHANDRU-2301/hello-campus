import type { Prisma, PrismaClient } from '@prisma/client';

import { mapUserRecord, userWithRolesInclude } from './auth.mapper';
import type { RefreshTokenRecord, UserWithPasswordRecord } from './auth.types';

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
  findUserByIdentifierCode(identifier: string): Promise<UserWithPasswordRecord | null>;
  findUserById(userId: string): Promise<UserWithPasswordRecord | null>;
  updateLastLogin(userId: string): Promise<void>;
  recordFailedLoginAttempt(userId: string, maxAttempts: number, lockoutMs: number): Promise<void>;
  resetFailedLoginAttempts(userId: string): Promise<void>;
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
      const normalized = email.trim().toLowerCase();
      if (!normalized) return null;
      const row = await prisma.user.findFirst({
        where: { email: { equals: normalized, mode: 'insensitive' } },
        include: userWithRolesInclude,
      });
      return row ? mapUserRecord(row) : null;
    },

    async findUserByIdentifierCode(identifier) {
      const normalized = identifier.trim();
      if (!normalized) return null;
      const matches = await prisma.user.findMany({
        where: {
          OR: [
            { studentProfile: { rollNumber: { equals: normalized, mode: 'insensitive' } } },
            { facultyProfile: { staffId: { equals: normalized, mode: 'insensitive' } } },
          ],
        },
        take: 2,
        include: userWithRolesInclude,
      });
      if (matches.length !== 1) return null;
      return mapUserRecord(matches[0]!);
    },

    async findUserById(userId) {
      const row = await prisma.user.findUnique({
        where: { id: userId },
        include: userWithRolesInclude,
      });
      return row ? mapUserRecord(row) : null;
    },

    async updateLastLogin(userId) {
      await prisma.user.update({
        where: { id: userId },
        data: { lastLoginAt: new Date(), failedLoginAttempts: 0, lockedUntil: null },
      });
    },

    async recordFailedLoginAttempt(userId, maxAttempts, lockoutMs) {
      const now = Date.now();
      await prisma.$transaction(async (tx) => {
        const cur = await tx.user.findUnique({
          where: { id: userId },
          select: { failedLoginAttempts: true, lockedUntil: true },
        });
        if (!cur) return;
        const lockExpired = cur.lockedUntil !== null && cur.lockedUntil.getTime() <= now;
        const baseAttempts = lockExpired ? 0 : cur.failedLoginAttempts;
        const nextAttempts = baseAttempts + 1;
        await tx.user.update({
          where: { id: userId },
          data: {
            failedLoginAttempts: nextAttempts,
            lockedUntil: nextAttempts >= maxAttempts ? new Date(now + lockoutMs) : null,
          },
        });
      });
    },

    async resetFailedLoginAttempts(userId) {
      await prisma.user.update({
        where: { id: userId },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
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
