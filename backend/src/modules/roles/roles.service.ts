import { ForbiddenError, NotFoundError } from '../../errors/AppError';
import { assertDepartmentScope, isCampusAdmin } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser, RoleAssignmentSummary } from '../auth/auth.types';
import type { RolesRepository, RoleSummary } from './roles.repository';
import type { AssignRoleInput, CreateRoleInput } from './roles.schema';

const ADMIN_ROLE_CODES = new Set(['SUPER_ADMIN', 'COLLEGE_ADMIN', 'DEPARTMENT_ADMIN']);

export interface RolesService {
  listRoles(): Promise<readonly RoleSummary[]>;
  createRole(input: CreateRoleInput): Promise<RoleSummary>;
  assignRole(actor: AuthenticatedUser, input: AssignRoleInput): Promise<RoleAssignmentSummary>;
}

/** Coordinates role catalog inspection, extensible role creation, and anti-escalation role assignment. */
export function createRolesService(repo: RolesRepository): RolesService {
  return {
    listRoles: () => repo.listRoles(),
    createRole: (input) => repo.createRole(input),
    async assignRole(actor, input) {
      if (ADMIN_ROLE_CODES.has(input.roleCode) && !actor.roles.includes('SUPER_ADMIN')) {
        throw new ForbiddenError('Only Super Admin can assign administrative roles');
      }
      const target = await repo.getTargetUserRoles(input.targetUserId);
      if (!target) {
        throw new NotFoundError('Target user was not found');
      }
      const targetIsAdmin =
        target.isWebOnlyAdmin || target.roles.some((r) => ADMIN_ROLE_CODES.has(r));
      if (targetIsAdmin && !actor.roles.includes('SUPER_ADMIN')) {
        throw new ForbiddenError('Only Super Admin can manage administrator role assignments');
      }
      if (!isCampusAdmin(actor)) {
        if (ADMIN_ROLE_CODES.has(input.roleCode)) {
          throw new ForbiddenError('Scoped admins cannot assign administrative roles');
        }
        if (input.scopeType !== 'DEPARTMENT') {
          throw new ForbiddenError('Scoped admins can only assign roles within a department');
        }
        assertDepartmentScope(actor, input.scopeId);
      }
      return repo.assignRoleToUser(actor.id, input);
    },
  };
}
