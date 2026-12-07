import { ForbiddenError } from '../../errors/AppError';
import { assertDepartmentScope, isCampusAdmin } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser, RoleAssignmentSummary } from '../auth/auth.types';
import type { RolesRepository, RoleSummary } from './roles.repository';
import type { AssignRoleInput, CreateRoleInput } from './roles.schema';

export interface RolesService {
  listRoles(): Promise<readonly RoleSummary[]>;
  createRole(input: CreateRoleInput): Promise<RoleSummary>;
  assignRole(actor: AuthenticatedUser, input: AssignRoleInput): Promise<RoleAssignmentSummary>;
}

/** Coordinates role catalog inspection, extensible role creation, and scoped role assignment. */
export function createRolesService(repo: RolesRepository): RolesService {
  return {
    listRoles: () => repo.listRoles(),
    createRole: (input) => repo.createRole(input),
    assignRole: (actor, input) => {
      if (input.roleCode === 'SUPER_ADMIN' && !actor.roles.includes('SUPER_ADMIN')) {
        throw new ForbiddenError('Only Super Admin can assign SUPER_ADMIN');
      }
      if (!isCampusAdmin(actor)) {
        if (input.scopeType !== 'DEPARTMENT') {
          throw new ForbiddenError('Scoped admins can only assign roles within a department');
        }
        assertDepartmentScope(actor, input.scopeId);
      }
      return repo.assignRoleToUser(actor.id, input);
    },
  };
}
