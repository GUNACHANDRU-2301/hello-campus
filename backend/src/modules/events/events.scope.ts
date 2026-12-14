import { ForbiddenError, NotFoundError, ValidationError } from '../../errors/AppError';
import { getHodDepartmentIds, isCampusAdmin } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { EventsRepository } from './events.repository';
import type { EventVisibilityFilter, EventRawRecord } from './events.types';

/** Resolves DB-backed student, faculty, and HOD visibility scopes for campus events. */
export async function resolveEventViewerContext(
  repo: Pick<EventsRepository, 'findStudentScope' | 'findFacultyScope'>,
  actor: AuthenticatedUser
): Promise<EventVisibilityFilter> {
  const campusAdmin = isCampusAdmin(actor);
  const hod = actor.roles.includes('DEPARTMENT_ADMIN');
  const [studentScope, facultyScope] = await Promise.all([
    actor.roles.includes('STUDENT') && !campusAdmin
      ? repo.findStudentScope(actor.id)
      : Promise.resolve(null),
    actor.roles.includes('FACULTY') && !campusAdmin
      ? repo.findFacultyScope(actor.id)
      : Promise.resolve(null),
  ]);

  return {
    viewerUserId: actor.id,
    isCampusAdmin: campusAdmin,
    isDepartmentAdmin: hod,
    hodDepartmentIds: getHodDepartmentIds(actor),
    studentClassId: studentScope?.classId ?? null,
    studentDepartmentId: studentScope?.departmentId ?? null,
    facultyPublishedClassIds: facultyScope?.publishedClassIds ?? [],
    facultyDepartmentIds: facultyScope?.departmentIds ?? [],
  };
}

function hodOwnsEventScope(
  hodDeptIds: readonly string[],
  row: Pick<
    EventRawRecord,
    'visibility' | 'targetDepartmentId' | 'targetClassDepartmentIds' | 'organizingDepartmentId'
  >
): boolean {
  if (row.visibility === 'COLLEGE') return false;
  if (row.visibility === 'DEPARTMENT') {
    return Boolean(row.targetDepartmentId && hodDeptIds.includes(row.targetDepartmentId));
  }
  return (
    row.targetClassDepartmentIds.length > 0 &&
    row.targetClassDepartmentIds.every((deptId) => hodDeptIds.includes(deptId))
  );
}

/** Checks whether the caller is authorized to read an event (unpublished restricted strictly). */
export function hasEventReadVisibility(
  actor: AuthenticatedUser,
  row: EventRawRecord,
  ctx: EventVisibilityFilter
): boolean {
  if (row.deletedAt !== null) return false;
  if (ctx.isCampusAdmin || row.createdByUserId === actor.id) return true;

  const isHodInScope = ctx.isDepartmentAdmin && hodOwnsEventScope(ctx.hodDepartmentIds, row);
  if (row.workflowStatus === 'DRAFT' || row.workflowStatus === 'PENDING_APPROVAL') {
    return isHodInScope;
  }

  if (row.visibility === 'COLLEGE') return true;
  if (isHodInScope) return true;

  if (row.visibility === 'DEPARTMENT' && row.targetDepartmentId) {
    if (ctx.studentDepartmentId === row.targetDepartmentId) return true;
    if (ctx.facultyDepartmentIds.includes(row.targetDepartmentId)) return true;
  }

  if (row.visibility === 'CLASS' && row.targetClassIds.length > 0) {
    if (ctx.studentClassId && row.targetClassIds.includes(ctx.studentClassId)) return true;
    if (row.targetClassIds.some((cid) => ctx.facultyPublishedClassIds.includes(cid))) return true;
  }

  return false;
}

/** Validates and resolves visibility targets and organizing department for create/update writes. */
export async function resolveAndAuthorizeEventTargets(
  repo: Pick<
    EventsRepository,
    'departmentExists' | 'findClassDepartmentId' | 'findFacultyScope'
  >,
  actor: AuthenticatedUser,
  input: {
    readonly visibility: 'college' | 'department' | 'class';
    readonly targetDepartmentId?: string | null;
    readonly targetClassIds?: readonly string[];
    readonly organizingDepartmentId?: string | null;
    readonly publish?: boolean;
  }
): Promise<{
  readonly targetDepartmentId: string | null;
  readonly targetClassIds: readonly string[];
  readonly organizingDepartmentId: string | null;
  readonly canDirectPublish: boolean;
}> {
  const campusAdmin = isCampusAdmin(actor);
  const isHod = actor.roles.includes('DEPARTMENT_ADMIN');
  const hodDepts = getHodDepartmentIds(actor);
  const facultyScope = actor.roles.includes('FACULTY')
    ? await repo.findFacultyScope(actor.id)
    : null;

  let organizingDepartmentId = input.organizingDepartmentId ?? null;
  if (organizingDepartmentId) {
    if (!(await repo.departmentExists(organizingDepartmentId))) {
      throw new NotFoundError('Organizing department not found');
    }
    if (!campusAdmin && isHod && !hodDepts.includes(organizingDepartmentId)) {
      throw new ForbiddenError('HOD may not organize events under another department');
    }
  } else if (!campusAdmin && isHod && hodDepts.length === 1) {
    organizingDepartmentId = hodDepts[0]!;
  } else if (!campusAdmin && facultyScope && facultyScope.departmentIds.length === 1) {
    organizingDepartmentId = facultyScope.departmentIds[0]!;
  }

  if (input.visibility === 'college') {
    const canManageCollege = campusAdmin && actor.permissions.includes('event:manage_college');
    const canSubmit = actor.permissions.includes('event:submit');
    if (input.publish && !canManageCollege) {
      throw new ForbiddenError('Only College Admin or Super Admin may publish college-wide events');
    }
    if (!canManageCollege && !canSubmit) {
      throw new ForbiddenError('Insufficient permissions to create college-wide event requests');
    }
    return {
      targetDepartmentId: null,
      targetClassIds: [],
      organizingDepartmentId,
      canDirectPublish: canManageCollege,
    };
  }

  if (input.visibility === 'department') {
    const canManageDept =
      campusAdmin || (isHod && actor.permissions.includes('event:manage_department'));
    const canSubmit = actor.permissions.includes('event:submit');
    if (!canManageDept && !canSubmit) {
      throw new ForbiddenError('Insufficient permissions for department events');
    }

    let deptId = input.targetDepartmentId ?? null;
    if (!campusAdmin) {
      if (isHod) {
        if (!deptId && hodDepts.length === 1) deptId = hodDepts[0]!;
        if (!deptId || !hodDepts.includes(deptId)) {
          throw new ForbiddenError('HOD may only manage events within own department');
        }
      } else if (facultyScope) {
        if (!deptId && facultyScope.departmentIds.length === 1) deptId = facultyScope.departmentIds[0]!;
        if (!deptId || !facultyScope.departmentIds.includes(deptId)) {
          throw new ForbiddenError('Faculty may only submit department events within own department');
        }
      }
    } else {
      if (!deptId) throw new ValidationError('targetDepartmentId is required for department visibility');
      if (!(await repo.departmentExists(deptId))) throw new NotFoundError('Target department not found');
    }

    if (input.publish && !canManageDept) {
      throw new ForbiddenError('Faculty cannot directly publish events; submit for approval instead');
    }
    return {
      targetDepartmentId: deptId,
      targetClassIds: [],
      organizingDepartmentId: organizingDepartmentId ?? deptId,
      canDirectPublish: canManageDept,
    };
  }

  // visibility === 'class'
  const classIds = [...new Set(input.targetClassIds ?? [])];
  if (classIds.length === 0) {
    throw new ValidationError('targetClassIds must contain at least one class ID for class visibility');
  }
  const classDepts = await Promise.all(classIds.map((cid) => repo.findClassDepartmentId(cid)));
  if (classDepts.some((d) => !d)) {
    throw new NotFoundError('One or more target classes do not exist');
  }
  const canManageDept =
    campusAdmin || (isHod && actor.permissions.includes('event:manage_department'));

  if (!campusAdmin) {
    if (isHod) {
      if (classDepts.some((d) => !d || !hodDepts.includes(d))) {
        throw new ForbiddenError('HOD may only target classes within own department');
      }
    } else if (facultyScope) {
      if (classIds.some((cid) => !facultyScope.publishedClassIds.includes(cid))) {
        throw new ForbiddenError('Faculty may only submit class events for assigned taught classes');
      }
    } else {
      throw new ForbiddenError('Insufficient permissions for class events');
    }
  }

  if (input.publish && !canManageDept) {
    throw new ForbiddenError('Faculty cannot directly publish class events; submit for approval instead');
  }

  return {
    targetDepartmentId: null,
    targetClassIds: classIds,
    organizingDepartmentId,
    canDirectPublish: canManageDept,
  };
}

/** Enforces lifecycle manager permissions (HOD own-dept, Campus Admin all; Faculty never self-approves). */
export function assertEventManagerScope(
  actor: AuthenticatedUser,
  existing: EventRawRecord,
  options: { readonly requireApprovalPermission?: boolean } = {}
): void {
  if (existing.deletedAt !== null) {
    throw new NotFoundError('Event not found');
  }
  if (isCampusAdmin(actor)) return;

  const isHod = actor.roles.includes('DEPARTMENT_ADMIN');
  const hodDepts = getHodDepartmentIds(actor);
  if (options.requireApprovalPermission && !actor.permissions.includes('event:approve')) {
    throw new ForbiddenError('You do not have permission to approve or reject event requests');
  }
  if (isHod && actor.permissions.includes('event:manage_department') && hodOwnsEventScope(hodDepts, existing)) {
    return;
  }
  throw new ForbiddenError('Only authorized department HOD or Campus Admin may manage this event');
}
