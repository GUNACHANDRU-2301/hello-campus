import { ForbiddenError } from '../../errors/AppError';
import {
  assertDepartmentScope,
  getHodDepartmentIds,
  isCampusAdmin,
} from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { ProvisionedUserRecord, UsersRepository } from './users.repository';
import type { CreateUserInput, ListUsersQueryInput } from './users.schema';

export interface UsersService {
  list(
    actor: AuthenticatedUser,
    query: ListUsersQueryInput
  ): Promise<readonly ProvisionedUserRecord[]>;
  create(actor: AuthenticatedUser, input: CreateUserInput): Promise<ProvisionedUserRecord>;
}

/** Coordinates scoped user provisioning with strict anti-role-escalation rules. */
export function createUsersService(repo: UsersRepository): UsersService {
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
  };
}
