import { randomUUID } from 'node:crypto';

import { ConflictError, NotFoundError, ValidationError } from '../../src/errors/AppError';
import type { AuthRepository } from '../../src/modules/auth/auth.repository';
import type { RefreshTokenRecord, UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type { RolesRepository, RoleSummary } from '../../src/modules/roles/roles.repository';
import { buildSeededTestState, TEST_ENV } from './testFixtures';

export { TEST_ENV };

export interface TestHarnessState {
  users: Map<string, UserWithPasswordRecord>;
  tokens: Map<string, RefreshTokenRecord>;
  roles: Map<string, RoleSummary>;
  audits: Array<{ action: string; actorUserId?: string | null; targetId?: string }>;
  dbUp: boolean;
}

export async function createIntegrationRepositories() {
  const { users, roles, ids } = await buildSeededTestState();
  const state: TestHarnessState = {
    users,
    tokens: new Map(),
    roles,
    audits: [],
    dbUp: true,
  };

  const authRepo: AuthRepository = {
    findUserByEmail(email) {
      const normalized = email.trim().toLowerCase();
      return Promise.resolve([...state.users.values()].find((u) => u.email === normalized) ?? null);
    },
    findUserByIdentifierCode(identifier) {
      const normalized = identifier.trim().toLowerCase();
      const matches = [...state.users.values()].filter(
        (u) => u.rollOrStaffId?.trim().toLowerCase() === normalized
      );
      return Promise.resolve(matches.length === 1 ? matches[0]! : null);
    },
    findUserById(userId) {
      return Promise.resolve(state.users.get(userId) ?? null);
    },
    updateLastLogin(userId) {
      const user = state.users.get(userId);
      if (user) {
        state.users.set(userId, { ...user, failedLoginAttempts: 0, lockedUntil: null });
      }
      return Promise.resolve();
    },
    recordFailedLoginAttempt(userId, maxAttempts, lockoutMs) {
      const user = state.users.get(userId);
      if (user) {
        const now = Date.now();
        const lockExpired = Boolean(user.lockedUntil && user.lockedUntil.getTime() <= now);
        const base = lockExpired ? 0 : (user.failedLoginAttempts ?? 0);
        const nextAttempts = base + 1;
        state.users.set(userId, {
          ...user,
          failedLoginAttempts: nextAttempts,
          lockedUntil: nextAttempts >= maxAttempts ? new Date(now + lockoutMs) : null,
        });
      }
      return Promise.resolve();
    },
    resetFailedLoginAttempts(userId) {
      const user = state.users.get(userId);
      if (user) state.users.set(userId, { ...user, failedLoginAttempts: 0, lockedUntil: null });
      return Promise.resolve();
    },
    createRefreshToken(data) {
      const row: RefreshTokenRecord = {
        id: data.id,
        userId: data.userId,
        familyId: data.familyId,
        tokenHash: data.tokenHash,
        replacedById: null,
        expiresAt: data.expiresAt,
        revokedAt: null,
        deviceLabel: data.deviceLabel ?? null,
      };
      state.tokens.set(row.id, row);
      return Promise.resolve(row);
    },
    findRefreshTokenByHash(tokenHash) {
      return Promise.resolve(
        [...state.tokens.values()].find((t) => t.tokenHash === tokenHash) ?? null
      );
    },
    rotateRefreshToken(oldTokenId, nextToken) {
      const old = state.tokens.get(oldTokenId);
      if (old) {
        state.tokens.set(oldTokenId, { ...old, revokedAt: new Date(), replacedById: nextToken.id });
      }
      return this.createRefreshToken(nextToken).then(() => undefined);
    },
    rotateRefreshTokenAtomically(params) {
      // Synchronous check + mutate ensures concurrent in-memory requests serialize cleanly.
      const stored = [...state.tokens.values()].find((t) => t.tokenHash === params.tokenHash);
      if (!stored) return Promise.resolve({ status: 'NOT_FOUND' as const });

      const now = new Date();
      if (stored.revokedAt !== null || stored.replacedById !== null) {
        for (const [id, row] of state.tokens.entries()) {
          if (row.familyId === stored.familyId && !row.revokedAt) {
            state.tokens.set(id, { ...row, revokedAt: now });
          }
        }
        state.audits.push({
          action: 'REFRESH_TOKEN_REUSE_DETECTED',
          actorUserId: stored.userId,
          targetId: stored.familyId,
        });
        return Promise.resolve({ status: 'REUSE_DETECTED' as const, stored });
      }

      if (stored.expiresAt.getTime() <= now.getTime()) {
        state.tokens.set(stored.id, { ...stored, revokedAt: now });
        return Promise.resolve({ status: 'EXPIRED' as const, stored });
      }

      const user = state.users.get(stored.userId);
      if (!user || !user.isActive) {
        for (const [id, row] of state.tokens.entries()) {
          if (row.familyId === stored.familyId && !row.revokedAt) {
            state.tokens.set(id, { ...row, revokedAt: now });
          }
        }
        return Promise.resolve({ status: 'USER_INACTIVE' as const, stored });
      }

      state.tokens.set(stored.id, { ...stored, revokedAt: now, replacedById: params.nextToken.id });
      state.tokens.set(params.nextToken.id, {
        id: params.nextToken.id,
        userId: user.id,
        familyId: stored.familyId,
        tokenHash: params.nextToken.tokenHash,
        replacedById: null,
        expiresAt: params.nextToken.expiresAt,
        revokedAt: null,
        deviceLabel: params.deviceLabel ?? stored.deviceLabel ?? null,
      });
      return Promise.resolve({ status: 'ROTATED' as const, user });
    },
    revokeTokenById(tokenId) {
      const row = state.tokens.get(tokenId);
      if (row && !row.revokedAt) state.tokens.set(tokenId, { ...row, revokedAt: new Date() });
      return Promise.resolve();
    },
    revokeTokenFamily(familyId) {
      for (const [id, row] of state.tokens.entries()) {
        if (row.familyId === familyId && !row.revokedAt) {
          state.tokens.set(id, { ...row, revokedAt: new Date() });
        }
      }
      return Promise.resolve();
    },
    revokeAllUserSessionsAndUpdatePassword(userId, newHash) {
      const user = state.users.get(userId);
      if (user) {
        state.users.set(userId, {
          ...user,
          passwordHash: newHash,
          mustRotatePassword: false,
          tokenVersion: user.tokenVersion + 1,
        });
      }
      return this.revokeAllUserTokens(userId);
    },
    revokeAllUserTokens(userId) {
      const user = state.users.get(userId);
      if (user) state.users.set(userId, { ...user, tokenVersion: user.tokenVersion + 1 });
      for (const [id, row] of state.tokens.entries()) {
        if (row.userId === userId && !row.revokedAt) {
          state.tokens.set(id, { ...row, revokedAt: new Date() });
        }
      }
      return Promise.resolve();
    },
    recordAudit(data) {
      state.audits.push({
        action: data.action,
        actorUserId: data.actorUserId,
        targetId: data.targetId,
      });
      return Promise.resolve();
    },
  };

  const rolesRepo: RolesRepository = {
    listRoles: () => Promise.resolve([...state.roles.values()]),
    getTargetUserRoles(userId) {
      const target = state.users.get(userId);
      if (!target) return Promise.resolve(null);
      return Promise.resolve({
        roles: target.roles,
        isWebOnlyAdmin: target.assignments.some((a) => a.isWebOnly),
      });
    },
    createRole(input) {
      if (state.roles.has(input.code)) throw new ConflictError('Role already exists');
      const valid = new Set([
        'auth:self',
        'roles:read',
        'roles:write',
        'roles:assign',
        'users:read',
      ]);
      if (input.permissionCodes.some((p) => !valid.has(p))) {
        throw new ValidationError('Invalid permission code');
      }
      const created: RoleSummary = {
        id: randomUUID(),
        code: input.code,
        displayName: input.displayName,
        description: input.description ?? null,
        isSystem: false,
        isWebOnly: input.isWebOnly,
        permissions: [...new Set(input.permissionCodes)],
      };
      state.roles.set(created.code, created);
      return Promise.resolve(created);
    },
    assignRoleToUser(actorUserId, input) {
      const target = state.users.get(input.targetUserId);
      if (!target) throw new NotFoundError('User not found');
      const role = state.roles.get(input.roleCode);
      if (!role) throw new NotFoundError('Role not found');
      const assignment = {
        roleCode: role.code,
        displayName: role.displayName,
        scopeType: input.scopeType,
        scopeId: input.scopeId,
        isWebOnly: role.isWebOnly,
      };
      state.users.set(target.id, {
        ...target,
        roles: [...new Set([...target.roles, role.code])],
        permissions: [...new Set([...target.permissions, ...role.permissions])],
        assignments: [...target.assignments, assignment],
      });
      state.audits.push({ action: 'ROLE_ASSIGNED', actorUserId, targetId: target.id });
      return Promise.resolve(assignment);
    },
  };

  return {
    state,
    ids,
    healthRepo: { pingDatabase: () => Promise.resolve(state.dbUp) },
    authRepo,
    rolesRepo,
  };
}
