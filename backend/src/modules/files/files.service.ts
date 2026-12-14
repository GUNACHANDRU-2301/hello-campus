import { ForbiddenError, NotFoundError } from '../../errors/AppError';
import { assertDepartmentScope, isCampusAdmin } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import { sanitizeFilename } from './fileSniffer';
import type {
  AnnouncementFileAccessContext,
  EventFileAccessContext,
  FilesRepository,
  StoredFileAccessRecord,
} from './files.repository';
import type { StorageProvider } from './storage.interface';

export interface AuthorizedFileDownload {
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly stream: NodeJS.ReadableStream;
}

export interface FilesService {
  openAuthorizedDownload(actor: AuthenticatedUser, fileId: string): Promise<AuthorizedFileDownload>;
}

/** Enforces student/faculty/HOD/admin authorization and soft-delete checks before streaming files. */
export function createFilesService(repo: FilesRepository, storage: StorageProvider): FilesService {
  async function assertClassSharedFileAccess(
    actor: AuthenticatedUser,
    resource: {
      readonly classId: string;
      readonly departmentId: string;
      readonly facultyId: string;
    }
  ): Promise<void> {
    if (isCampusAdmin(actor)) return;
    if (actor.roles.includes('DEPARTMENT_ADMIN')) {
      assertDepartmentScope(actor, resource.departmentId);
      return;
    }
    if (actor.roles.includes('STUDENT')) {
      const classId = await repo.findStudentClassId(actor.id);
      if (classId === resource.classId) return;
      throw new ForbiddenError('Students can only download files belonging to their own class');
    }
    if (actor.roles.includes('FACULTY')) {
      const facultyId = await repo.findFacultyProfileId(actor.id);
      if (facultyId === resource.facultyId) return;
      throw new ForbiddenError('Faculty may only download their own subject files');
    }
    throw new ForbiddenError('Access denied for requested file');
  }

  async function assertSubmissionAccess(
    actor: AuthenticatedUser,
    sub: NonNullable<StoredFileAccessRecord['assignmentSubmission']>
  ): Promise<void> {
    if (isCampusAdmin(actor)) return;
    if (actor.roles.includes('DEPARTMENT_ADMIN')) {
      assertDepartmentScope(actor, sub.departmentId);
      return;
    }
    if (actor.roles.includes('STUDENT')) {
      if (sub.studentUserId === actor.id) return;
      throw new ForbiddenError('Students cannot download another student submission');
    }
    if (actor.roles.includes('FACULTY')) {
      const facultyId = await repo.findFacultyProfileId(actor.id);
      if (facultyId === sub.facultyId) return;
      throw new ForbiddenError('Faculty cannot download submissions from another faculty course');
    }
    throw new ForbiddenError('Access denied for requested submission file');
  }

  async function assertAnnouncementFileAccess(
    actor: AuthenticatedUser,
    ann: AnnouncementFileAccessContext,
    kindLabel: 'image' | 'attachment'
  ): Promise<void> {
    if (ann.deletedAt !== null) {
      throw new NotFoundError(`Announcement ${kindLabel} is no longer available`);
    }
    if (!actor.permissions.includes('announcement:read')) {
      throw new ForbiddenError(`Insufficient permissions to view announcement ${kindLabel}s`);
    }
    if (isCampusAdmin(actor)) return;
    if (ann.publishedAt.getTime() > Date.now() && ann.authorUserId !== actor.id) {
      throw new NotFoundError(`Announcement ${kindLabel} is not yet published`);
    }
    if (ann.audience === 'ALL') return;

    const classIds = [
      ...new Set([...(ann.targetClassId ? [ann.targetClassId] : []), ...(ann.targetClassIds ?? [])]),
    ];
    const classDeptIds = [
      ...new Set([
        ...(ann.targetClassDepartmentId ? [ann.targetClassDepartmentId] : []),
        ...(ann.targetClassDepartmentIds ?? []),
      ]),
    ];

    if (actor.roles.includes('DEPARTMENT_ADMIN')) {
      if (ann.audience === 'DEPARTMENT') {
        if (!ann.targetDepartmentId) {
          throw new ForbiddenError(`Access denied for announcement ${kindLabel}`);
        }
        assertDepartmentScope(actor, ann.targetDepartmentId);
        return;
      }
      if (classDeptIds.length === 0) {
        throw new ForbiddenError(`Access denied for announcement ${kindLabel}`);
      }
      const hodDepts = actor.assignments
        .filter((a) => a.roleCode === 'DEPARTMENT_ADMIN' && a.scopeType === 'DEPARTMENT')
        .map((a) => a.scopeId);
      if (classDeptIds.some((d) => hodDepts.includes(d))) return;
      throw new ForbiddenError(`HOD cannot access ${kindLabel}s outside own department`);
    }
    if (actor.roles.includes('STUDENT')) {
      const student = await repo.findStudentContext(actor.id);
      if (!student) throw new ForbiddenError('Student profile not found');
      if (ann.audience === 'DEPARTMENT' && student.departmentId === ann.targetDepartmentId) return;
      if (ann.audience === 'CLASS' && classIds.includes(student.classId)) return;
      throw new ForbiddenError(
        `Students cannot access ${kindLabel}s outside their announcement audience`
      );
    }
    if (actor.roles.includes('FACULTY')) {
      if (ann.authorUserId === actor.id) return;
      if (ann.audience === 'DEPARTMENT' && ann.targetDepartmentId) {
        const deptIds = await repo.findFacultyDepartmentIds(actor.id);
        if (deptIds.includes(ann.targetDepartmentId)) return;
      }
      if (ann.audience === 'CLASS' && classIds.length > 0) {
        const facultyId = await repo.findFacultyProfileId(actor.id);
        if (facultyId) {
          for (const cid of classIds) {
            if (await repo.facultyTeachesClass(facultyId, cid)) return;
          }
        }
      }
      throw new ForbiddenError(
        `Faculty cannot access ${kindLabel}s outside their teaching audience`
      );
    }
    throw new ForbiddenError(`Access denied for announcement ${kindLabel}`);
  }

  async function assertEventFileAccess(
    actor: AuthenticatedUser,
    evt: EventFileAccessContext,
    kindLabel: 'poster' | 'attachment'
  ): Promise<void> {
    if (evt.deletedAt !== null) {
      throw new NotFoundError(`Event ${kindLabel} is no longer available`);
    }
    if (!actor.permissions.includes('event:read')) {
      throw new ForbiddenError(`Insufficient permissions to view event ${kindLabel}s`);
    }
    if (isCampusAdmin(actor) || evt.createdByUserId === actor.id) return;

    const hodDepts = actor.assignments
      .filter((a) => a.roleCode === 'DEPARTMENT_ADMIN' && a.scopeType === 'DEPARTMENT')
      .map((a) => a.scopeId);

    const hasScopedHodAccess =
      actor.roles.includes('DEPARTMENT_ADMIN') &&
      ((evt.visibility === 'DEPARTMENT' &&
        Boolean(evt.targetDepartmentId && hodDepts.includes(evt.targetDepartmentId))) ||
        (evt.visibility === 'CLASS' &&
          evt.targetClassDepartmentIds.some((d) => hodDepts.includes(d))));

    if (evt.workflowStatus === 'DRAFT' || evt.workflowStatus === 'PENDING_APPROVAL') {
      if (hasScopedHodAccess) return;
      throw new ForbiddenError(`Unpublished event ${kindLabel} cannot be accessed`);
    }

    if (evt.visibility === 'COLLEGE') return;
    if (hasScopedHodAccess) return;

    if (actor.roles.includes('STUDENT')) {
      const student = await repo.findStudentContext(actor.id);
      if (!student) throw new ForbiddenError('Student profile not found');
      if (evt.visibility === 'DEPARTMENT' && student.departmentId === evt.targetDepartmentId) {
        return;
      }
      if (evt.visibility === 'CLASS' && evt.targetClassIds.includes(student.classId)) return;
      throw new ForbiddenError(`Students cannot access event ${kindLabel}s outside event scope`);
    }

    if (actor.roles.includes('FACULTY')) {
      if (evt.visibility === 'DEPARTMENT' && evt.targetDepartmentId) {
        const deptIds = await repo.findFacultyDepartmentIds(actor.id);
        if (deptIds.includes(evt.targetDepartmentId)) return;
      }
      if (evt.visibility === 'CLASS' && evt.targetClassIds.length > 0) {
        const facultyId = await repo.findFacultyProfileId(actor.id);
        if (facultyId) {
          for (const cid of evt.targetClassIds) {
            if (await repo.facultyTeachesClass(facultyId, cid)) return;
          }
        }
      }
      throw new ForbiddenError(`Faculty cannot access event ${kindLabel}s outside event scope`);
    }

    throw new ForbiddenError(`Access denied for event ${kindLabel}`);
  }

  return {
    async openAuthorizedDownload(actor, fileId) {
      const file = await repo.findFileAccessContext(fileId);
      if (!file) throw new NotFoundError('File not found');

      if (file.assignmentSubmission) {
        await assertSubmissionAccess(actor, file.assignmentSubmission);
      } else if (file.learningMaterial) {
        await assertClassSharedFileAccess(actor, file.learningMaterial);
      } else if (file.assignmentBrief) {
        await assertClassSharedFileAccess(actor, file.assignmentBrief);
      } else if (file.announcementImage) {
        await assertAnnouncementFileAccess(actor, file.announcementImage, 'image');
      } else if (file.announcementAttachment) {
        await assertAnnouncementFileAccess(actor, file.announcementAttachment, 'attachment');
      } else if (file.eventPoster) {
        await assertEventFileAccess(actor, file.eventPoster, 'poster');
      } else if (file.eventAttachment) {
        await assertEventFileAccess(actor, file.eventAttachment, 'attachment');
      } else if (!isCampusAdmin(actor) && file.uploadedByUserId !== actor.id) {
        throw new ForbiddenError('Access denied for unlinked file');
      }

      if (!(await storage.exists(file.storageKey))) {
        throw new NotFoundError('Stored file payload could not be located');
      }

      return {
        fileName: sanitizeFilename(file.originalName),
        mimeType: file.detectedMimeType,
        sizeBytes: file.sizeBytes,
        stream: storage.readStream(file.storageKey),
      };
    },
  };
}
