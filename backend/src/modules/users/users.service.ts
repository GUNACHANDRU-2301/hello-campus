import { ForbiddenError, NotFoundError, ValidationError } from '../../errors/AppError';
import { hashPassword } from '../../lib/crypto';
import {
  assertDepartmentScope,
  getHodDepartmentIds,
  isCampusAdmin,
} from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { BulkUsersRepository } from './users.bulkRepository';
import { type BulkAccountType, buildCsvTemplate, generateTemporaryPassword } from './users.csv';
import {
  type BulkImportCommitResponse,
  type BulkImportPreviewResponse,
  commitUsersBulkImport,
  previewUsersBulkImport,
} from './users.import';
import type { ProvisionedUserRecord, UsersRepository } from './users.repository';
import type { CreateUserInput, ListUsersQueryInput, UpdateStudentInput } from './users.schema';

const ADMIN_ROLE_CODES = new Set(['SUPER_ADMIN', 'COLLEGE_ADMIN', 'DEPARTMENT_ADMIN']);

export interface ResetUserPasswordResult {
  readonly user: ProvisionedUserRecord;
  readonly generated: boolean;
  readonly temporaryPassword?: string;
}

export interface UsersService {
  list(
    actor: AuthenticatedUser,
    query: ListUsersQueryInput
  ): Promise<readonly ProvisionedUserRecord[]>;
  create(actor: AuthenticatedUser, input: CreateUserInput): Promise<ProvisionedUserRecord>;
  getImportTemplate(accountType: BulkAccountType): string;
  previewImport(
    actor: AuthenticatedUser,
    accountType: BulkAccountType,
    buffer: Buffer
  ): Promise<BulkImportPreviewResponse>;
  commitImport(
    actor: AuthenticatedUser,
    accountType: BulkAccountType,
    buffer: Buffer,
    requestId?: string
  ): Promise<BulkImportCommitResponse>;
  unlockUser(
    actor: AuthenticatedUser,
    targetUserId: string,
    requestId?: string
  ): Promise<ProvisionedUserRecord>;
  resetUserPassword(
    actor: AuthenticatedUser,
    targetUserId: string,
    temporaryPassword?: string,
    requestId?: string
  ): Promise<ResetUserPasswordResult>;
  deactivateUser(
    actor: AuthenticatedUser,
    targetUserId: string,
    requestId?: string
  ): Promise<ProvisionedUserRecord>;
  reactivateUser(
    actor: AuthenticatedUser,
    targetUserId: string,
    requestId?: string
  ): Promise<ProvisionedUserRecord>;
  updateStudentDetails(
    actor: AuthenticatedUser,
    targetUserId: string,
    input: UpdateStudentInput,
    requestId?: string
  ): Promise<ProvisionedUserRecord>;
}

function assertCanManageTargetUser(actor: AuthenticatedUser, target: ProvisionedUserRecord): void {
  const targetIsAdmin =
    target.roles.some((r) => ADMIN_ROLE_CODES.has(r)) ||
    target.assignments.some((a) => a.isWebOnly);
  if (targetIsAdmin && !actor.roles.includes('SUPER_ADMIN')) {
    throw new ForbiddenError('Only Super Admin can manage administrator accounts');
  }
  if (!isCampusAdmin(actor)) {
    const hodDepts = getHodDepartmentIds(actor);
    const targetDeptIds = [
      ...(target.student ? [target.student.departmentId] : []),
      ...(target.faculty?.departmentIds ?? []),
    ];
    if (targetDeptIds.length === 0 || !targetDeptIds.every((id) => hodDepts.includes(id))) {
      throw new ForbiddenError('Access is restricted to your own department');
    }
  }
}

/** Coordinates scoped user provisioning, CSV bulk import, and admin lifecycle actions. */
export function createUsersService(
  repo: UsersRepository,
  bulkRepo?: BulkUsersRepository
): UsersService {
  const requireBulkRepo = (): BulkUsersRepository => {
    if (!bulkRepo) throw new Error('BulkUsersRepository is required for CSV import operations');
    return bulkRepo;
  };

  const loadManagedTarget = async (actor: AuthenticatedUser, targetUserId: string) => {
    const target = await repo.findById(targetUserId);
    if (!target) throw new NotFoundError('User account not found');
    assertCanManageTargetUser(actor, target);
    return target;
  };

  return {
    list(actor, query) {
      if (query.departmentId) {
        assertDepartmentScope(actor, query.departmentId);
        return repo.list({ departmentIds: [query.departmentId] });
      }
      if (isCampusAdmin(actor)) return repo.list();
      return repo.list({ departmentIds: getHodDepartmentIds(actor) });
    },

    create(actor, input) {
      if (input.accountType === 'SUPER_ADMIN' && !actor.roles.includes('SUPER_ADMIN')) {
        throw new ForbiddenError('Only Super Admin can provision SUPER_ADMIN accounts');
      }
      if (!isCampusAdmin(actor)) {
        if (input.accountType !== 'STUDENT' && input.accountType !== 'FACULTY') {
          throw new ForbiddenError('HOD can only provision STUDENT or FACULTY accounts');
        }
        if (input.accountType === 'STUDENT') {
          assertDepartmentScope(actor, input.departmentId);
        } else {
          for (const deptId of input.departmentIds) {
            assertDepartmentScope(actor, deptId);
          }
        }
      }
      return repo.createUser(actor.id, input);
    },

    getImportTemplate(accountType) {
      return buildCsvTemplate(accountType);
    },

    previewImport(actor, accountType, buffer) {
      return previewUsersBulkImport(requireBulkRepo(), actor, accountType, buffer);
    },

    commitImport(actor, accountType, buffer, requestId) {
      return commitUsersBulkImport(requireBulkRepo(), actor, accountType, buffer, requestId);
    },

    async unlockUser(actor, targetUserId, requestId) {
      await loadManagedTarget(actor, targetUserId);
      return repo.unlockAccount(actor.id, targetUserId, requestId);
    },

    async resetUserPassword(actor, targetUserId, temporaryPassword, requestId) {
      await loadManagedTarget(actor, targetUserId);
      if (actor.id === targetUserId) {
        throw new ValidationError('Use change-password to rotate your own password');
      }
      const trimmed = temporaryPassword?.trim();
      const generated = !trimmed;
      const plain = trimmed || generateTemporaryPassword();
      const newPasswordHash = await hashPassword(plain);
      const user = await repo.resetPassword({
        actorUserId: actor.id,
        targetUserId,
        newPasswordHash,
        generated,
        requestId,
      });
      return generated
        ? { user, generated: true, temporaryPassword: plain }
        : { user, generated: false };
    },

    async deactivateUser(actor, targetUserId, requestId) {
      await loadManagedTarget(actor, targetUserId);
      if (actor.id === targetUserId) {
        throw new ValidationError('You cannot deactivate your own account');
      }
      return repo.setActiveState({
        actorUserId: actor.id,
        targetUserId,
        isActive: false,
        requestId,
      });
    },

    async reactivateUser(actor, targetUserId, requestId) {
      await loadManagedTarget(actor, targetUserId);
      return repo.setActiveState({
        actorUserId: actor.id,
        targetUserId,
        isActive: true,
        requestId,
      });
    },

    async updateStudentDetails(actor, targetUserId, input, requestId) {
      const target = await loadManagedTarget(actor, targetUserId);
      if (!target.student) {
        throw new ValidationError('Only student accounts can update student identity details');
      }
      return repo.updateStudentDetails({
        actorUserId: actor.id,
        targetUserId,
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.rollNumber !== undefined
          ? { rollNumber: input.rollNumber.trim().toUpperCase() }
          : {}),
        requestId,
      });
    },
  };
}
