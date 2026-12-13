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

function resolveRowTargetClassIds(row: AnnouncementRawRecord): readonly string[] {
  return [...new Set([...(row.targetClassId ? [row.targetClassId] : []), ...row.targetClassIds])];
}

function resolveRowTargetClassDeptIds(row: AnnouncementRawRecord): readonly string[] {
  return [
    ...new Set([
      ...(row.targetClassDepartmentId ? [row.targetClassDepartmentId] : []),
      ...row.targetClassDepartmentIds,
    ]),
  ];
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
  if (row.audience === 'CLASS') {
    const classIds = resolveRowTargetClassIds(row);
    const deptIds = resolveRowTargetClassDeptIds(row);
    if (ctx.isDepartmentAdmin && deptIds.some((d) => ctx.hodDepartmentIds.includes(d))) {
      return true;
    }
    if (ctx.studentClassId && classIds.includes(ctx.studentClassId)) return true;
    if (classIds.some((c) => ctx.facultyPublishedClassIds.includes(c))) return true;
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
  readonly targetClassIds: readonly string[];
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
      targetClassIds: [],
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
      targetClassIds: [],
      targetDepartmentId: deptId,
      authorFacultyId: facultyScope?.facultyId ?? null,
    };
  }

  if (!actor.permissions.includes('announcement:write_class')) {
    throw new ForbiddenError('Insufficient permissions to publish class announcements');
  }
  const requestedClassIds = [
    ...new Set([...(body.targetClassId ? [body.targetClassId] : []), ...(body.targetClassIds ?? [])]),
  ];
  if (isAdmin || isHod) {
    if (requestedClassIds.length === 0) {
      throw new ValidationError('targetClassId or targetClassIds is required for class audience');
    }
    const hodDepts = getHodDepartmentIds(actor);
    const deptIds = await Promise.all(
      requestedClassIds.map((cid) => repo.findClassDepartmentId(cid))
    );
    if (deptIds.some((d) => !d)) throw new NotFoundError('Target class not found');
    if (!isAdmin && deptIds.some((d) => !d || !hodDepts.includes(d))) {
      throw new ForbiddenError('HOD may only target classes within own department');
    }
    return {
      targetClassId: requestedClassIds.length === 1 ? requestedClassIds[0]! : null,
      targetClassIds: requestedClassIds,
      targetDepartmentId: null,
      authorFacultyId: facultyScope?.facultyId ?? null,
    };
  }
  if (!facultyScope) {
    throw new ForbiddenError('Faculty profile required to publish class announcements');
  }
  let targetClassIds = requestedClassIds;
  if (targetClassIds.length === 0) {
    if (facultyScope.publishedClassIds.length === 1) {
      targetClassIds = [facultyScope.publishedClassIds[0]!];
    } else if (facultyScope.publishedClassIds.length > 1) {
      throw new ValidationError('Multiple taught classes found; specify targetClassId');
    } else {
      throw new ForbiddenError('Faculty may only publish to assigned published classes');
    }
  }
  if (targetClassIds.some((cid) => !facultyScope.publishedClassIds.includes(cid))) {
    throw new ForbiddenError('Faculty may only publish announcements to assigned classes');
  }
  return {
    targetClassId: targetClassIds.length === 1 ? targetClassIds[0]! : null,
    targetClassIds,
    targetDepartmentId: null,
    authorFacultyId: facultyScope.facultyId,
  };
}
