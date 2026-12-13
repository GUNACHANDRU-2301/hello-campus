import { ForbiddenError, NotFoundError, ValidationError } from '../../errors/AppError';
import { getHodDepartmentIds, isCampusAdmin } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import { sniffAndValidateFile } from '../files/fileSniffer';
import type { StorageProvider } from '../files/storage.interface';
import type { PushOutboxService } from '../notifications/pushOutbox.service';
import {
  assertFacultyOwnsAssignmentScope,
  listPrivateAssignmentComments,
  postPrivateAssignmentComment,
} from './assignments.commentsService';
import { mapAssignmentToDto } from './assignments.mappers';
import type { AssignmentsRepository } from './assignments.repository';
import type { CreateAssignmentBody, CreateCommentBody } from './assignments.schema';
import type {
  AssignmentCommentDto,
  AssignmentDto,
  FacultySubmissionDto,
  PendingReviewDto,
  UploadedFileTxInput,
} from './assignments.types';

export interface AssignmentsService {
  listAssignments(actor: AuthenticatedUser): Promise<readonly AssignmentDto[]>;
  listPendingReviews(actor: AuthenticatedUser): Promise<readonly PendingReviewDto[]>;
  createAssignment(
    actor: AuthenticatedUser,
    body: CreateAssignmentBody,
    file?: { readonly buffer: Buffer; readonly originalname: string }
  ): Promise<AssignmentDto>;
  submitAssignment(
    actor: AuthenticatedUser,
    assignmentId: string,
    file: { readonly buffer: Buffer; readonly originalname: string }
  ): Promise<AssignmentDto>;
  listSubmissions(
    actor: AuthenticatedUser,
    assignmentId: string
  ): Promise<readonly FacultySubmissionDto[]>;
  listComments(
    actor: AuthenticatedUser,
    assignmentId: string,
    studentId?: string
  ): Promise<readonly AssignmentCommentDto[]>;
  postComment(
    actor: AuthenticatedUser,
    assignmentId: string,
    input: CreateCommentBody
  ): Promise<AssignmentCommentDto>;
}

/** Coordinates scoped assignments, single-per-student submissions, and private 1:1 comment threads. */
export function createAssignmentsService(
  repo: AssignmentsRepository,
  storage: StorageProvider,
  maxUploadBytes: number,
  pushOutbox?: Pick<PushOutboxService, 'triggerFlush'>
): AssignmentsService {
  async function saveValidatedFile(raw: {
    readonly buffer: Buffer;
    readonly originalname: string;
  }): Promise<UploadedFileTxInput> {
    const sniffed = sniffAndValidateFile(raw.buffer, raw.originalname, maxUploadBytes);
    const stored = await storage.save(raw.buffer, sniffed.extension);
    return {
      originalName: sniffed.sanitizedOriginalName,
      detectedMimeType: sniffed.detectedMimeType,
      extension: sniffed.extension,
      storageProvider: stored.storageProvider,
      storageKey: stored.storageKey,
      sizeBytes: stored.sizeBytes,
      sha256: stored.sha256,
    };
  }

  return {
    async listAssignments(actor) {
      if (isCampusAdmin(actor)) {
        const list = await repo.listDepartmentAssignments(null);
        return list.map((a) => mapAssignmentToDto(a, null));
      }
      if (actor.roles.includes('DEPARTMENT_ADMIN')) {
        const list = await repo.listDepartmentAssignments(getHodDepartmentIds(actor));
        return list.map((a) => mapAssignmentToDto(a, null));
      }
      if (actor.roles.includes('FACULTY')) {
        const facultyId = await repo.findFacultyProfileId(actor.id);
        if (!facultyId) throw new NotFoundError('Faculty profile not found');
        const list = await repo.listFacultyAssignments(facultyId);
        return list.map((a) => mapAssignmentToDto(a, null));
      }
      if (actor.roles.includes('STUDENT')) {
        const student = await repo.findStudentProfile(actor.id);
        if (!student) throw new NotFoundError('Student profile not found');
        const items = await repo.listStudentAssignments(student.classId, student.id);
        return items.map(({ assignment, submission }) =>
          mapAssignmentToDto(assignment, submission)
        );
      }
      throw new ForbiddenError('Insufficient privileges to read assignments');
    },

    async listPendingReviews(actor) {
      const facultyId = await repo.findFacultyProfileId(actor.id);
      if (!facultyId) return [];
      return repo.listPendingReviewsForFaculty(facultyId);
    },

    async createAssignment(actor, body, file) {
      const facultyId = await repo.findFacultyProfileId(actor.id);
      if (!facultyId) {
        throw new ForbiddenError('Only teaching faculty may create assignments');
      }
      const courseLookup =
        body.subjectTitle ?? body.courseTitle ?? body.courseCode ?? body.classOrCourseCode!;
      const targets = await repo.findFacultyTeachingTargets(facultyId, courseLookup, body.classId);
      if (targets.length === 0) {
        throw new ForbiddenError(
          'Faculty may only create assignments for their own published class/subject'
        );
      }
      if (targets.length > 1) {
        throw new ValidationError('Multiple classes found for this subject; specify classId');
      }

      const target = targets[0]!;
      const savedFile = file ? await saveValidatedFile(file) : null;
      try {
        const created = await repo.createAssignmentInTx({
          classId: target.classId,
          facultyId: target.facultyId,
          actorUserId: actor.id,
          courseCode: target.courseCode,
          courseTitle: target.courseTitle,
          title: body.title,
          description: body.description,
          dueAt: new Date(body.dueAtIso),
          allowResubmission: body.allowResubmission,
          allowLateSubmission: body.allowLateSubmission,
          file: savedFile,
        });
        pushOutbox?.triggerFlush();
        return created;
      } catch (err) {
        if (savedFile) await storage.delete(savedFile.storageKey);
        throw err;
      }
    },

    async submitAssignment(actor, assignmentId, file) {
      const student = await repo.findStudentProfile(actor.id);
      if (!student) throw new NotFoundError('Student profile not found');

      const assignment = await repo.findAssignmentById(assignmentId);
      if (!assignment) throw new NotFoundError('Assignment not found');
      if (assignment.classId !== student.classId) {
        throw new ForbiddenError('Students may only submit assignments for their own class');
      }

      const existing = await repo.findSubmission(assignment.id, student.id);
      if (existing && !assignment.allowResubmission) {
        throw new ForbiddenError('Resubmission is disabled for this assignment');
      }

      const now = new Date();
      const isLate = now.getTime() > assignment.dueAt.getTime();
      if (isLate && !assignment.allowLateSubmission) {
        throw new ForbiddenError('Late submissions are closed for this assignment');
      }

      const savedFile = await saveValidatedFile(file);
      try {
        const result = await repo.upsertSubmissionInTx({
          assignmentId: assignment.id,
          classId: assignment.classId,
          studentId: student.id,
          actorUserId: actor.id,
          submittedAt: now,
          isLate,
          file: savedFile,
        });
        if (result.replacedStorageKey) {
          await storage.delete(result.replacedStorageKey);
        }
        return result.dto;
      } catch (err) {
        await storage.delete(savedFile.storageKey);
        throw err;
      }
    },

    async listSubmissions(actor, assignmentId) {
      const assignment = await repo.findAssignmentById(assignmentId);
      if (!assignment) throw new NotFoundError('Assignment not found');
      await assertFacultyOwnsAssignmentScope(repo, actor, assignment);
      return repo.listAssignmentSubmissions(assignment.id, assignment.classId);
    },

    listComments(actor, assignmentId, requestedStudentId) {
      return listPrivateAssignmentComments(repo, actor, assignmentId, requestedStudentId);
    },

    postComment(actor, assignmentId, input) {
      return postPrivateAssignmentComment(repo, actor, assignmentId, input);
    },
  };
}
