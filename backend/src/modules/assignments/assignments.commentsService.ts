import { ForbiddenError, NotFoundError, ValidationError } from '../../errors/AppError';
import { assertDepartmentScope, isCampusAdmin } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { AssignmentsRepository } from './assignments.repository';
import type { CreateCommentBody } from './assignments.schema';
import type { AssignmentCommentDto, AssignmentRawRecord } from './assignments.types';

/** Ensures caller is Campus Admin, dept HOD, or the faculty author of `assignment`. */
export async function assertFacultyOwnsAssignmentScope(
  repo: AssignmentsRepository,
  actor: AuthenticatedUser,
  assignment: AssignmentRawRecord
): Promise<void> {
  if (isCampusAdmin(actor)) return;
  if (actor.roles.includes('DEPARTMENT_ADMIN')) {
    assertDepartmentScope(actor, assignment.departmentId);
    return;
  }
  const facultyId = await repo.findFacultyProfileId(actor.id);
  if (!facultyId || assignment.facultyId !== facultyId) {
    throw new ForbiddenError('Faculty may only access their own assignments');
  }
}

/** Handles private 1:1 student-faculty comment listing and posting with strict thread isolation. */
export async function listPrivateAssignmentComments(
  repo: AssignmentsRepository,
  actor: AuthenticatedUser,
  assignmentId: string,
  requestedStudentId?: string
): Promise<readonly AssignmentCommentDto[]> {
  const assignment = await repo.findAssignmentById(assignmentId);
  if (!assignment) throw new NotFoundError('Assignment not found');

  if (actor.roles.includes('STUDENT') && !isCampusAdmin(actor)) {
    const student = await repo.findStudentProfile(actor.id);
    if (!student || student.classId !== assignment.classId) {
      throw new ForbiddenError('Students may only view comments for their own class assignments');
    }
    if (requestedStudentId && requestedStudentId !== student.id) {
      throw new ForbiddenError('Students may only view their own private comment thread');
    }
    return repo.listCommentsForThread(assignment.id, student.id);
  }

  await assertFacultyOwnsAssignmentScope(repo, actor, assignment);
  if (requestedStudentId) {
    const inClass = await repo.isStudentEnrolledInClass(requestedStudentId, assignment.classId);
    if (!inClass) throw new ValidationError('Student is not enrolled in this assignment class');
  }
  return repo.listCommentsForThread(assignment.id, requestedStudentId);
}

export async function postPrivateAssignmentComment(
  repo: AssignmentsRepository,
  actor: AuthenticatedUser,
  assignmentId: string,
  input: CreateCommentBody
): Promise<AssignmentCommentDto> {
  const assignment = await repo.findAssignmentById(assignmentId);
  if (!assignment) throw new NotFoundError('Assignment not found');

  if (actor.roles.includes('STUDENT') && !isCampusAdmin(actor)) {
    const student = await repo.findStudentProfile(actor.id);
    if (!student || student.classId !== assignment.classId) {
      throw new ForbiddenError('Students may only comment on their own class assignments');
    }
    if (input.studentId && input.studentId !== student.id) {
      throw new ForbiddenError('Students may only post to their own private comment thread');
    }
    return repo.createCommentInTx({
      assignmentId: assignment.id,
      classId: assignment.classId,
      threadStudentId: student.id,
      actorUserId: actor.id,
      authorRole: 'student',
      body: input.body,
    });
  }

  await assertFacultyOwnsAssignmentScope(repo, actor, assignment);
  const threadStudentId =
    input.studentId ??
    (await repo.resolveSingleStudentForThread(assignment.id, assignment.classId));
  if (!threadStudentId) {
    throw new ValidationError('Specify studentId for a private student-faculty comment reply');
  }
  if (!(await repo.isStudentEnrolledInClass(threadStudentId, assignment.classId))) {
    throw new ValidationError('Target student is not enrolled in this class');
  }

  return repo.createCommentInTx({
    assignmentId: assignment.id,
    classId: assignment.classId,
    threadStudentId,
    actorUserId: actor.id,
    authorRole: 'faculty',
    body: input.body,
  });
}
