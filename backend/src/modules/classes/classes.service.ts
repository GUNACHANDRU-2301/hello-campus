import { NotFoundError } from '../../errors/AppError';
import {
  assertDepartmentScope,
  getHodDepartmentIds,
  isCampusAdmin,
} from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { ClassesRepository, ClassSectionRecord } from './classes.repository';
import type { ClassQueryInput, CreateClassInput, UpdateClassInput } from './classes.schema';

export interface ClassesService {
  list(actor: AuthenticatedUser, query: ClassQueryInput): Promise<readonly ClassSectionRecord[]>;
  getById(actor: AuthenticatedUser, id: string): Promise<ClassSectionRecord>;
  create(actor: AuthenticatedUser, input: CreateClassInput): Promise<ClassSectionRecord>;
  update(
    actor: AuthenticatedUser,
    id: string,
    input: UpdateClassInput
  ): Promise<ClassSectionRecord>;
}

/** Coordinates department-scoped class CRUD (HOD strictly within own department). */
export function createClassesService(repo: ClassesRepository): ClassesService {
  return {
    list(actor, query) {
      if (query.departmentId) {
        assertDepartmentScope(actor, query.departmentId);
        return repo.list({ departmentIds: [query.departmentId] });
      }
      if (isCampusAdmin(actor)) return repo.list();
      return repo.list({ departmentIds: getHodDepartmentIds(actor) });
    },

    async getById(actor, id) {
      const cls = await repo.findById(id);
      if (!cls) throw new NotFoundError('Class not found');
      assertDepartmentScope(actor, cls.departmentId);
      return cls;
    },

    create(actor, input) {
      assertDepartmentScope(actor, input.departmentId);
      return repo.create(input);
    },

    async update(actor, id, input) {
      const existing = await repo.findById(id);
      if (!existing) throw new NotFoundError('Class not found');
      assertDepartmentScope(actor, existing.departmentId);
      return repo.update(id, input);
    },
  };
}
