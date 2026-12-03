import type { RoleAssignmentSummary } from '../auth/auth.types';
import type { RolesRepository, RoleSummary } from './roles.repository';
import type { AssignRoleInput, CreateRoleInput } from './roles.schema';

export interface RolesService {
  listRoles(): Promise<readonly RoleSummary[]>;
  createRole(input: CreateRoleInput): Promise<RoleSummary>;
  assignRole(actorUserId: string, input: AssignRoleInput): Promise<RoleAssignmentSummary>;
}

/** Coordinates role catalog inspection, extensible role creation, and scoped role assignment. */
export function createRolesService(repo: RolesRepository): RolesService {
  return {
    listRoles: () => repo.listRoles(),
    createRole: (input) => repo.createRole(input),
    assignRole: (actorUserId, input) => repo.assignRoleToUser(actorUserId, input),
  };
}
