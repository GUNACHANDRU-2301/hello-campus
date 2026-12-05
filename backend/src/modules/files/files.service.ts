import { ForbiddenError, NotFoundError } from '../../errors/AppError';
import { assertDepartmentScope, isCampusAdmin } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import { sanitizeFilename } from './fileSniffer';
import type { FilesRepository, StoredFileAccessRecord } from './files.repository';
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

  async function assertAnnouncementImageAccess(
    actor: AuthenticatedUser,
    img: NonNullable<StoredFileAccessRecord['announcementImage']>
  ): Promise<void> {
    if (img.deletedAt !== null) {
      throw new NotFoundError('Announcement image is no longer available');
    }
    if (!actor.permissions.includes('announcement:read')) {
      throw new ForbiddenError('Insufficient permissions to view announcement images');
    }
    if (isCampusAdmin(actor)) return;
    if (img.publishedAt.getTime() > Date.now() && img.authorUserId !== actor.id) {
      throw new NotFoundError('Announcement image is not yet published');
    }
    if (img.audience === 'ALL') return;

    if (actor.roles.includes('DEPARTMENT_ADMIN')) {
      const deptId =
        img.audience === 'DEPARTMENT' ? img.targetDepartmentId : img.targetClassDepartmentId;
      if (!deptId) throw new ForbiddenError('Access denied for announcement image');
      assertDepartmentScope(actor, deptId);
      return;
    }
    if (actor.roles.includes('STUDENT')) {
      const student = await repo.findStudentContext(actor.id);
      if (!student) throw new ForbiddenError('Student profile not found');
      if (img.audience === 'DEPARTMENT' && student.departmentId === img.targetDepartmentId) return;
      if (img.audience === 'CLASS' && student.classId === img.targetClassId) return;
      throw new ForbiddenError('Students cannot access images outside their announcement audience');
    }
    if (actor.roles.includes('FACULTY')) {
      if (img.authorUserId === actor.id) return;
      if (img.audience === 'DEPARTMENT' && img.targetDepartmentId) {
        const deptIds = await repo.findFacultyDepartmentIds(actor.id);
        if (deptIds.includes(img.targetDepartmentId)) return;
      }
      if (img.audience === 'CLASS' && img.targetClassId) {
        const facultyId = await repo.findFacultyProfileId(actor.id);
        if (facultyId && (await repo.facultyTeachesClass(facultyId, img.targetClassId))) return;
      }
      throw new ForbiddenError('Faculty cannot access images outside their teaching audience');
    }
    throw new ForbiddenError('Access denied for announcement image');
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
        await assertAnnouncementImageAccess(actor, file.announcementImage);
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
