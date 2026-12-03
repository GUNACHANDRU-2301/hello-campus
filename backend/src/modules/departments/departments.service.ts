import { NotFoundError } from '../../errors/AppError';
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
  create(input: CreateDepartmentInput): Promise<DepartmentRecord>;
  update(id: string, input: UpdateDepartmentInput): Promise<DepartmentRecord>;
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

    create: (input) => repo.create(input),
    update: (id, input) => repo.update(id, input),
  };
}
