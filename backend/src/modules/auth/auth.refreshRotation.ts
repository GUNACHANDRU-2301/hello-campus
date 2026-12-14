import type { PrismaClient } from '@prisma/client';

import { acquireSortedAdvisoryXactLocks } from '../../lib/pgAdvisoryLock';
import { mapUserRecord, userWithRolesInclude } from './auth.mapper';
import type { CreateRefreshTokenData } from './auth.repository';
import type { RefreshTokenRecord, UserWithPasswordRecord } from './auth.types';

export interface AtomicRefreshRotationParams {
  readonly tokenHash: string;
  readonly nextToken: Omit<CreateRefreshTokenData, 'userId' | 'familyId' | 'deviceLabel'>;
  readonly deviceLabel?: string | null;
  readonly requestId?: string;
}

export type AtomicRefreshRotationResult =
  | { readonly status: 'NOT_FOUND' }
  | { readonly status: 'REUSE_DETECTED'; readonly stored: RefreshTokenRecord }
  | { readonly status: 'EXPIRED'; readonly stored: RefreshTokenRecord }
  | { readonly status: 'USER_INACTIVE'; readonly stored: RefreshTokenRecord }
  | { readonly status: 'ROTATED'; readonly user: UserWithPasswordRecord };

/** Atomically validates, serializes via advisory locks, and rotates a refresh token in PostgreSQL. */
export async function rotateRefreshTokenInTx(
  prisma: PrismaClient,
  params: AtomicRefreshRotationParams
): Promise<AtomicRefreshRotationResult> {
  const initial = await prisma.refreshToken.findUnique({
    where: { tokenHash: params.tokenHash },
    select: { id: true, familyId: true, userId: true },
  });
  if (!initial) {
    return { status: 'NOT_FOUND' };
  }

  return prisma.$transaction(async (tx) => {
    await acquireSortedAdvisoryXactLocks(tx, [
      `auth-refresh:family:${initial.familyId}`,
      `auth-refresh:user:${initial.userId}`,
    ]);

    const stored = await tx.refreshToken.findUnique({ where: { tokenHash: params.tokenHash } });
    if (!stored) {
      return { status: 'NOT_FOUND' };
    }

    const now = new Date();
    if (stored.revokedAt !== null || stored.replacedById !== null) {
      await tx.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.authAuditLog.create({
        data: {
          actorUserId: stored.userId,
          action: 'REFRESH_TOKEN_REUSE_DETECTED',
          targetType: 'RefreshTokenFamily',
          targetId: stored.familyId,
          requestId: params.requestId ?? null,
        },
      });
      return { status: 'REUSE_DETECTED', stored };
    }

    if (stored.expiresAt.getTime() <= now.getTime()) {
      await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: now },
      });
      return { status: 'EXPIRED', stored };
    }

    const userRow = await tx.user.findUnique({
      where: { id: stored.userId },
      include: userWithRolesInclude,
    });
    const user = userRow ? mapUserRecord(userRow) : null;
    if (!user || !user.isActive) {
      await tx.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      return { status: 'USER_INACTIVE', stored };
    }

    // Conditional claim ensures two concurrent callers can never issue duplicate successors.
    const claimed = await tx.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null, replacedById: null },
      data: { revokedAt: now, replacedById: params.nextToken.id },
    });
    if (claimed.count !== 1) {
      await tx.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      return { status: 'REUSE_DETECTED', stored };
    }

    await tx.refreshToken.create({
      data: {
        id: params.nextToken.id,
        userId: user.id,
        familyId: stored.familyId,
        tokenHash: params.nextToken.tokenHash,
        expiresAt: params.nextToken.expiresAt,
        deviceLabel: params.deviceLabel ?? stored.deviceLabel ?? null,
      },
    });

    return { status: 'ROTATED', user };
  });
}

/** Revokes all active tokens for a user while holding the user auth advisory lock. */
export async function revokeUserTokensInTx(
  prisma: PrismaClient,
  userId: string,
  newPasswordHash?: string
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await acquireSortedAdvisoryXactLocks(tx, [`auth-refresh:user:${userId}`]);
    await tx.user.update({
      where: { id: userId },
      data: newPasswordHash
        ? {
            passwordHash: newPasswordHash,
            mustRotatePassword: false,
            tokenVersion: { increment: 1 },
          }
        : { tokenVersion: { increment: 1 } },
    });
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}
