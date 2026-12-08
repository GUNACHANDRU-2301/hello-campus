import { Writable } from 'node:stream';

import { ForbiddenError, NotFoundError } from '../../src/errors/AppError';
import { createLogger } from '../../src/lib/logger';
import type { AuthenticatedUser } from '../../src/modules/auth/auth.types';
import type {
  RolesRepository,
  TargetUserRoleContext,
} from '../../src/modules/roles/roles.repository';
import { createRolesService } from '../../src/modules/roles/roles.service';

function makeActor(roles: readonly string[]): AuthenticatedUser {
  return {
    id: 'actor-1',
    email: 'actor@campus.edu',
    fullName: 'Actor User',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles,
    permissions: ['roles:read', 'roles:assign'],
    assignments: [],
  };
}

function makeRolesRepo(targets: Record<string, TargetUserRoleContext>): RolesRepository {
  return {
    listRoles: () => Promise.resolve([]),
    getTargetUserRoles: (uid) => Promise.resolve(targets[uid] ?? null),
    createRole: () => Promise.reject(new Error('not used')),
    assignRoleToUser: (_actorUserId, input) =>
      Promise.resolve({
        roleCode: input.roleCode,
        displayName: input.roleCode,
        scopeType: input.scopeType,
        scopeId: input.scopeId,
        isWebOnly: false,
      }),
  };
}

describe('Roles Policy & Logger Redaction Unit Tests', () => {
  const targets: Record<string, TargetUserRoleContext> = {
    'u-sa': { roles: ['SUPER_ADMIN'], isWebOnlyAdmin: true },
    'u-ca': { roles: ['COLLEGE_ADMIN'], isWebOnlyAdmin: true },
    'u-hod': { roles: ['DEPARTMENT_ADMIN'], isWebOnlyAdmin: true },
    'u-web-custom': { roles: ['CUSTOM_MOD'], isWebOnlyAdmin: true },
    'u-fac': { roles: ['FACULTY'], isWebOnlyAdmin: false },
  };
  const service = createRolesService(makeRolesRepo(targets));

  it('blocks COLLEGE_ADMIN and HOD from assigning roles to admin-role holders', async () => {
    const collegeAdmin = makeActor(['COLLEGE_ADMIN']);
    const hod = makeActor(['DEPARTMENT_ADMIN']);

    for (const targetUserId of ['u-sa', 'u-ca', 'u-hod', 'u-web-custom']) {
      await expect(
        service.assignRole(collegeAdmin, {
          targetUserId,
          roleCode: 'FACULTY',
          scopeType: 'CAMPUS',
          scopeId: '',
        })
      ).rejects.toThrow(ForbiddenError);

      await expect(
        service.assignRole(hod, {
          targetUserId,
          roleCode: 'FACULTY',
          scopeType: 'CAMPUS',
          scopeId: '',
        })
      ).rejects.toThrow(ForbiddenError);
    }
  });

  it('blocks non-SUPER_ADMIN callers from assigning admin roles to any user', async () => {
    const collegeAdmin = makeActor(['COLLEGE_ADMIN']);
    const hod = makeActor(['DEPARTMENT_ADMIN']);

    for (const roleCode of ['SUPER_ADMIN', 'COLLEGE_ADMIN', 'DEPARTMENT_ADMIN']) {
      await expect(
        service.assignRole(collegeAdmin, {
          targetUserId: 'u-fac',
          roleCode,
          scopeType: 'CAMPUS',
          scopeId: '',
        })
      ).rejects.toThrow(ForbiddenError);

      await expect(
        service.assignRole(hod, {
          targetUserId: 'u-fac',
          roleCode,
          scopeType: 'CAMPUS',
          scopeId: '',
        })
      ).rejects.toThrow(ForbiddenError);
    }
  });

  it('allows COLLEGE_ADMIN on non-admin users for non-admin roles, SUPER_ADMIN on admin targets, and 404s unknown targets', async () => {
    const collegeAdmin = makeActor(['COLLEGE_ADMIN']);
    const superAdmin = makeActor(['SUPER_ADMIN']);

    await expect(
      service.assignRole(collegeAdmin, {
        targetUserId: 'u-fac',
        roleCode: 'MENTOR',
        scopeType: 'DEPARTMENT',
        scopeId: 'dept-1',
      })
    ).resolves.toMatchObject({ roleCode: 'MENTOR', scopeType: 'DEPARTMENT', scopeId: 'dept-1' });

    await expect(
      service.assignRole(superAdmin, {
        targetUserId: 'u-ca',
        roleCode: 'DEPARTMENT_ADMIN',
        scopeType: 'DEPARTMENT',
        scopeId: 'dept-1',
      })
    ).resolves.toMatchObject({ roleCode: 'DEPARTMENT_ADMIN', scopeType: 'DEPARTMENT' });

    await expect(
      service.assignRole(superAdmin, {
        targetUserId: 'missing',
        roleCode: 'FACULTY',
        scopeType: 'CAMPUS',
        scopeId: '',
      })
    ).rejects.toThrow(NotFoundError);
  });

  it('redacts password, temporaryPassword, generatedPasswords, and dateOfBirth in Pino log output', () => {
    const chunks: string[] = [];
    const destination = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        chunks.push(chunk.toString('utf8'));
        callback();
      },
    });
    const logger = createLogger({ logLevel: 'info', nodeEnv: 'test' }, destination);

    logger.info(
      {
        password: 'PlainLoginPass!1',
        temporaryPassword: 'TempResetPass!2',
        generatedPasswords: [{ staffId: 'FAC1', temporaryPassword: 'GenPass!3' }],
        dateOfBirth: '2004-05-14',
        body: {
          password: 'BodyLoginPass!4',
          temporaryPassword: 'BodyTempPass!5',
          dateOfBirth: '14052004',
        },
        result: {
          temporaryPassword: 'ResultTempPass!6',
          generatedPasswords: [{ staffId: 'FAC2', temporaryPassword: 'ResultGen!7' }],
        },
        safeMessage: 'visible-audit-field',
      },
      'w3 log check'
    );

    const output = chunks.join('');
    for (const secret of [
      'PlainLoginPass!1',
      'TempResetPass!2',
      'GenPass!3',
      '2004-05-14',
      'BodyLoginPass!4',
      'BodyTempPass!5',
      '14052004',
      'ResultTempPass!6',
      'ResultGen!7',
    ]) {
      expect(output).not.toContain(secret);
    }
    expect(output).toContain('[REDACTED]');
    expect(output).toContain('visible-audit-field');
  });
});
