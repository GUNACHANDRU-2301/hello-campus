import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

import type { AppEnv } from '../../src/config/env';
import { hashPassword } from '../../src/lib/crypto';
import type { AuthRepository } from '../../src/modules/auth/auth.repository';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type { RoleSummary } from '../../src/modules/roles/roles.repository';

export const TEST_ENV: AppEnv = {
  nodeEnv: 'test',
  port: 4001,
  logLevel: 'silent',
  databaseUrl: 'postgresql://test:test@localhost:5432/hello_campus_test',
  corsOrigins: ['http://localhost:8081'],
  jwtAccessSecret: 'integration-test-access-secret-32-chars-minimum',
  jwtRefreshSecret: 'integration-test-refresh-secret-32-chars-minimum',
  jwtAccessTtl: '15m',
  jwtRefreshTtlDays: 7,
  rateLimitWindowMs: 60_000,
  rateLimitMaxRequests: 200,
  authRateLimitMaxRequests: 20,
  uploadDir: path.join(os.tmpdir(), 'hello-campus-test-uploads'),
  maxUploadBytes: 10 * 1024 * 1024,
};

export async function buildSeededTestState() {
  const passwordHash = await hashPassword('CampusPass!123');
  const studentId = randomUUID();
  const hodId = randomUUID();
  const superAdminId = randomUUID();

  const roles = new Map<string, RoleSummary>([
    [
      'STUDENT',
      {
        id: randomUUID(),
        code: 'STUDENT',
        displayName: 'Student',
        description: null,
        isSystem: true,
        isWebOnly: false,
        permissions: ['auth:self'],
      },
    ],
    [
      'DEPARTMENT_ADMIN',
      {
        id: randomUUID(),
        code: 'DEPARTMENT_ADMIN',
        displayName: 'Department Admin (HOD)',
        description: null,
        isSystem: true,
        isWebOnly: true,
        permissions: ['auth:self', 'roles:read', 'users:read'],
      },
    ],
    [
      'SUPER_ADMIN',
      {
        id: randomUUID(),
        code: 'SUPER_ADMIN',
        displayName: 'Super Admin',
        description: null,
        isSystem: true,
        isWebOnly: true,
        permissions: ['auth:self', 'roles:read', 'roles:write', 'roles:assign', 'users:read'],
      },
    ],
  ]);

  const users = new Map<string, UserWithPasswordRecord>([
    [
      studentId,
      {
        id: studentId,
        email: 'student@campus.edu',
        rollOrStaffId: '26STU001',
        studentDateOfBirth: new Date(Date.UTC(2004, 4, 14)),
        fullName: 'Asha Student',
        passwordHash,
        isActive: true,
        tokenVersion: 0,
        mustRotatePassword: false,
        roles: ['STUDENT'],
        permissions: ['auth:self'],
        assignments: [
          {
            roleCode: 'STUDENT',
            displayName: 'Student',
            scopeType: 'CLASS',
            scopeId: 'I-MCA-A',
            isWebOnly: false,
          },
        ],
      },
    ],
    [
      hodId,
      {
        id: hodId,
        email: 'hod@campus.edu',
        rollOrStaffId: 'FAC-HOD-01',
        fullName: 'Dr. Ravi HOD',
        passwordHash,
        isActive: true,
        tokenVersion: 0,
        mustRotatePassword: false,
        roles: ['DEPARTMENT_ADMIN'],
        permissions: ['auth:self', 'roles:read', 'users:read'],
        assignments: [
          {
            roleCode: 'DEPARTMENT_ADMIN',
            displayName: 'Department Admin (HOD)',
            scopeType: 'DEPARTMENT',
            scopeId: 'MCA',
            isWebOnly: true,
          },
        ],
      },
    ],
    [
      superAdminId,
      {
        id: superAdminId,
        email: 'superadmin@campus.edu',
        fullName: 'Super Admin',
        passwordHash,
        isActive: true,
        tokenVersion: 0,
        mustRotatePassword: false,
        roles: ['SUPER_ADMIN'],
        permissions: ['auth:self', 'roles:read', 'roles:write', 'roles:assign', 'users:read'],
        assignments: [
          {
            roleCode: 'SUPER_ADMIN',
            displayName: 'Super Admin',
            scopeType: 'CAMPUS',
            scopeId: '',
            isWebOnly: true,
          },
        ],
      },
    ],
  ]);

  return { users, roles, ids: { studentId, hodId, superAdminId } };
}

/** Shared read-only AuthRepository stub for module authorization integration suites. */
export function makeAuthRepoStub(usersMap: Map<string, UserWithPasswordRecord>): AuthRepository {
  return {
    findUserByEmail: () => Promise.resolve(null),
    findUserByIdentifierCode: () => Promise.resolve(null),
    findUserById: (id) => Promise.resolve(usersMap.get(id) ?? null),
    updateLastLogin: () => Promise.resolve(),
    recordFailedLoginAttempt: () => Promise.resolve(),
    resetFailedLoginAttempts: () => Promise.resolve(),
    createRefreshToken: () => Promise.reject(new Error('unused')),
    findRefreshTokenByHash: () => Promise.resolve(null),
    rotateRefreshToken: () => Promise.resolve(),
    revokeTokenById: () => Promise.resolve(),
    revokeTokenFamily: () => Promise.resolve(),
    revokeAllUserSessionsAndUpdatePassword: () => Promise.resolve(),
    revokeAllUserTokens: () => Promise.resolve(),
    recordAudit: () => Promise.resolve(),
  };
}
