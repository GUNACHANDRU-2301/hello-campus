import { ForbiddenError, NotFoundError, ValidationError } from '../../errors/AppError';
import { getHodDepartmentIds, isCampusAdmin } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type {
  AnnouncementsRepository,
  AnnouncementsVisibilityFilter,
} from './announcements.repository';
import type { CreateAnnouncementBody } from './announcements.schema';
import type { AnnouncementRawRecord } from './announcements.types';

/** Resolves DB-derived student, faculty, and HOD scopes for list/detail visibility queries. */
export async function resolveAnnouncementViewerContext(
  repo: AnnouncementsRepository,
  actor: AuthenticatedUser
): Promise<AnnouncementsVisibilityFilter> {
  const isAdmin = isCampusAdmin(actor);
  const isHod = actor.roles.includes('DEPARTMENT_ADMIN');
  const [studentScope, facultyScope] = await Promise.all([
    actor.roles.includes('STUDENT') && !isAdmin
      ? repo.findStudentScope(actor.id)
      : Promise.resolve(null),
    actor.roles.includes('FACULTY') && !isAdmin
      ? repo.findFacultyScope(actor.id)
      : Promise.resolve(null),
  ]);

  return {
    viewerUserId: actor.id,
    isCampusAdmin: isAdmin,
    isDepartmentAdmin: isHod,
    hodDepartmentIds: getHodDepartmentIds(actor),
    studentClassId: studentScope?.classId ?? null,
    studentDepartmentId: studentScope?.departmentId ?? null,
    facultyPublishedClassIds: facultyScope?.publishedClassIds ?? [],
    facultyDepartmentIds: facultyScope?.departmentIds ?? [],
    now: new Date(),
  };
}

/** Enforces approved per-role read visibility policy (including published-only & non-deleted). */
export function hasAnnouncementReadVisibility(
  actor: AuthenticatedUser,
  row: AnnouncementRawRecord,
  ctx: AnnouncementsVisibilityFilter
): boolean {
  if (row.deletedAt !== null) return false;
  if (ctx.isCampusAdmin || row.authorUserId === actor.id) return true;
  if (row.publishedAt.getTime() > ctx.now.getTime()) return false;
  if (row.audience === 'ALL') return true;
  if (row.audience === 'DEPARTMENT' && row.targetDepartmentId) {
    if (ctx.isDepartmentAdmin && ctx.hodDepartmentIds.includes(row.targetDepartmentId)) return true;
    if (ctx.studentDepartmentId === row.targetDepartmentId) return true;
    if (ctx.facultyDepartmentIds.includes(row.targetDepartmentId)) return true;
  }
  if (row.audience === 'CLASS' && row.targetClassId) {
    if (
      ctx.isDepartmentAdmin &&
      row.targetClassDepartmentId &&
      ctx.hodDepartmentIds.includes(row.targetClassDepartmentId)
    ) {
      return true;
    }
    if (ctx.studentClassId === row.targetClassId) return true;
    if (ctx.facultyPublishedClassIds.includes(row.targetClassId)) return true;
  }
  return false;
}

/** Validates separate creation permissions and resolves server-trusted target IDs. */
export async function resolveAnnouncementCreateTargets(
  repo: AnnouncementsRepository,
  actor: AuthenticatedUser,
  body: CreateAnnouncementBody
): Promise<{
  readonly targetClassId: string | null;
  readonly targetDepartmentId: string | null;
  readonly authorFacultyId: string | null;
}> {
  const isAdmin = isCampusAdmin(actor);
  const isHod = actor.roles.includes('DEPARTMENT_ADMIN');
  const facultyScope = actor.roles.includes('FACULTY')
    ? await repo.findFacultyScope(actor.id)
    : null;

  if (body.audience === 'all') {
    if (!actor.permissions.includes('announcement:write_college') || !isAdmin) {
      throw new ForbiddenError(
        'Only College Admin or Super Admin may publish college-wide announcements'
      );
    }
    return {
      targetClassId: null,
      targetDepartmentId: null,
      authorFacultyId: facultyScope?.facultyId ?? null,
    };
  }

  if (body.audience === 'department') {
    if (!actor.permissions.includes('announcement:write_department')) {
      throw new ForbiddenError('Insufficient permissions to publish department announcements');
    }
    if (!isAdmin && !isHod) {
      throw new ForbiddenError('Only HOD or Campus Admin may publish department announcements');
    }
    let deptId = body.targetDepartmentId ?? null;
    if (!isAdmin) {
      const hodDepts = getHodDepartmentIds(actor);
      if (!deptId) {
        if (hodDepts.length === 1) deptId = hodDepts[0]!;
        else if (hodDepts.length > 1) throw new ValidationError('Specify targetDepartmentId');
      }
      if (!deptId || !hodDepts.includes(deptId)) {
        throw new ForbiddenError('HOD may only publish announcements for own department');
      }
    } else {
      if (!deptId)
        throw new ValidationError('targetDepartmentId is required for department audience');
      if (!(await repo.departmentExists(deptId))) throw new NotFoundError('Department not found');
    }
    return {
      targetClassId: null,
      targetDepartmentId: deptId,
      authorFacultyId: facultyScope?.facultyId ?? null,
    };
  }

  if (!actor.permissions.includes('announcement:write_class')) {
    throw new ForbiddenError('Insufficient permissions to publish class announcements');
  }
  let classId = body.targetClassId ?? null;
  if (isAdmin || isHod) {
    if (!classId) throw new ValidationError('targetClassId is required for class audience');
    const deptId = await repo.findClassDepartmentId(classId);
    if (!deptId) throw new NotFoundError('Target class not found');
    if (!isAdmin && !getHodDepartmentIds(actor).includes(deptId)) {
      throw new ForbiddenError('HOD may only target classes within own department');
    }
    return {
      targetClassId: classId,
      targetDepartmentId: null,
      authorFacultyId: facultyScope?.facultyId ?? null,
    };
  }
  if (!facultyScope) {
    throw new ForbiddenError('Faculty profile required to publish class announcements');
  }
  if (!classId) {
    if (facultyScope.publishedClassIds.length === 1) classId = facultyScope.publishedClassIds[0]!;
    else if (facultyScope.publishedClassIds.length > 1) {
      throw new ValidationError('Multiple taught classes found; specify targetClassId');
    } else {
      throw new ForbiddenError('Faculty may only publish to assigned published classes');
    }
  }
  if (!facultyScope.publishedClassIds.includes(classId)) {
    throw new ForbiddenError('Faculty may only publish announcements to assigned classes');
  }
  return {
    targetClassId: classId,
    targetDepartmentId: null,
    authorFacultyId: facultyScope.facultyId,
  };
}
