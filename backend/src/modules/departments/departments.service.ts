import { ForbiddenError, NotFoundError } from '../../errors/AppError';
import type { DeletedEntityResult } from '../../lib/safeDeleteGuard';
import {
  assertDepartmentScope,
  getHodDepartmentIds,
  isCampusAdmin,
} from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { DepartmentRecord, DepartmentsRepository } from './departments.repository';
import type { CreateDepartmentInput, UpdateDepartmentInput } from './departments.schema';

export interface DepartmentsService {
  listForUser(actor: AuthenticatedUser): Promise<readonly DepartmentRecord[]>;
  getByIdForUser(actor: AuthenticatedUser, id: string): Promise<DepartmentRecord>;
  create(actor: AuthenticatedUser, input: CreateDepartmentInput): Promise<DepartmentRecord>;
  update(
    actor: AuthenticatedUser,
    id: string,
    input: UpdateDepartmentInput
  ): Promise<DepartmentRecord>;
  remove(actor: AuthenticatedUser, id: string, requestId?: string): Promise<DeletedEntityResult>;
}

/** Coordinates department reads (HOD-scoped) and admin writes. */
export function createDepartmentsService(repo: DepartmentsRepository): DepartmentsService {
  return {
    listForUser(actor) {
      if (isCampusAdmin(actor)) return repo.list();
      return repo.list(getHodDepartmentIds(actor));
    },

    async getByIdForUser(actor, id) {
      assertDepartmentScope(actor, id);
      const dept = await repo.findById(id);
      if (!dept) throw new NotFoundError('Department not found');
      return dept;
    },

    async create(actor, input) {
      if (!isCampusAdmin(actor)) {
        throw new ForbiddenError('Only Super Admin and College Admin may create departments');
      }
      return repo.create(input);
    },
    async update(actor, id, input) {
      if (!isCampusAdmin(actor)) {
        throw new ForbiddenError('Only Super Admin and College Admin may update departments');
      }
      return repo.update(id, input);
    },

    async remove(actor, id, requestId) {
      if (!isCampusAdmin(actor)) {
        throw new ForbiddenError('Only Super Admin and College Admin may delete departments');
      }
      return repo.remove({ actorUserId: actor.id, id, requestId });
    },
  };
}
