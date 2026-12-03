import { formatFileSizeLabel } from '../files/fileSniffer';
import type {
  AssignmentCommentDto,
  AssignmentDto,
  AssignmentRawRecord,
  FacultySubmissionDto,
  FileSummaryDto,
  PendingReviewDto,
  SubmissionRawRecord,
} from './assignments.types';

export function mapFileSummary(
  file: {
    readonly id: string;
    readonly originalName: string;
    readonly detectedMimeType: string;
    readonly sizeBytes: number;
  } | null
): FileSummaryDto | null {
  if (!file) return null;
  return {
    fileId: file.id,
    name: file.originalName,
    sizeLabel: formatFileSizeLabel(file.sizeBytes),
    mimeType: file.detectedMimeType,
    downloadUrl: `/api/v1/files/${file.id}/download`,
  };
}

/** Derives assignment status (`pending | submitted | graded | overdue`) for one student view. */
export function resolveAssignmentStatusForStudent(
  dueAt: Date,
  submission: SubmissionRawRecord | null,
  now: Date = new Date()
): AssignmentDto['status'] {
  if (submission) {
    return submission.status === 'GRADED' ? 'graded' : 'submitted';
  }
  return now.getTime() > dueAt.getTime() ? 'overdue' : 'pending';
}

export function mapAssignmentToDto(
  assignment: AssignmentRawRecord,
  submission: SubmissionRawRecord | null,
  now: Date = new Date()
): AssignmentDto {
  const status = resolveAssignmentStatusForStudent(assignment.dueAt, submission, now);
  return {
    id: assignment.id,
    classId: assignment.classId,
    courseCode: assignment.courseCode,
    courseTitle: assignment.courseTitle,
    title: assignment.title,
    description: assignment.description,
    dueAtIso: assignment.dueAt.toISOString(),
    allowResubmission: assignment.allowResubmission,
    allowLateSubmission: assignment.allowLateSubmission,
    status,
    isLate: submission ? submission.isLate : now.getTime() > assignment.dueAt.getTime(),
    ...(submission?.scoreLabel ? { scoreLabel: submission.scoreLabel } : {}),
    attachment: mapFileSummary(assignment.attachmentFile),
    submittedAttachment: mapFileSummary(submission?.attachmentFile ?? null),
    ...(submission ? { submittedAtIso: submission.submittedAt.toISOString() } : {}),
  };
}

export function mapClassSubmissionsList(
  assignmentId: string,
  dueAt: Date,
  students: readonly {
    readonly id: string;
    readonly rollNumber: string;
    readonly user: { readonly fullName: string };
    readonly assignmentSubmissions: readonly {
      readonly id: string;
      readonly submittedAt: Date;
      readonly isLate: boolean;
      readonly status: 'SUBMITTED' | 'GRADED';
      readonly scoreLabel: string | null;
      readonly attachmentFile: { readonly id: string; readonly originalName: string };
    }[];
  }[],
  now: number = Date.now()
): readonly FacultySubmissionDto[] {
  return students.map((stu) => {
    const sub = stu.assignmentSubmissions[0];
    if (!sub) {
      return {
        submissionId: `pending-${stu.id}`,
        assignmentId,
        studentId: stu.id,
        studentName: stu.user.fullName,
        rollNumber: stu.rollNumber,
        isLate: now > dueAt.getTime(),
        status: now > dueAt.getTime() ? 'overdue' : 'pending',
      };
    }
    return {
      submissionId: sub.id,
      assignmentId,
      studentId: stu.id,
      studentName: stu.user.fullName,
      rollNumber: stu.rollNumber,
      submittedAtIso: sub.submittedAt.toISOString(),
      isLate: sub.isLate,
      attachmentName: sub.attachmentFile.originalName,
      attachmentDownloadUrl: `/api/v1/files/${sub.attachmentFile.id}/download`,
      status: sub.status === 'GRADED' ? 'graded' : 'submitted',
      ...(sub.scoreLabel ? { scoreLabel: sub.scoreLabel } : {}),
    };
  });
}

export function mapPendingReviewsList(
  rows: readonly {
    readonly id: string;
    readonly submittedAt: Date;
    readonly student: { readonly user: { readonly fullName: string } };
    readonly assignment: {
      readonly id: string;
      readonly title: string;
      readonly courseCode: string;
    };
  }[]
): readonly PendingReviewDto[] {
  return rows.map((row) => ({
    id: row.id,
    assignmentId: row.assignment.id,
    studentName: row.student.user.fullName,
    assignmentTitle: row.assignment.title,
    courseCode: row.assignment.courseCode,
    submittedAtIso: row.submittedAt.toISOString(),
  }));
}

export const ASSIGNMENT_RAW_INCLUDE = {
  classSection: { select: { departmentId: true } },
  attachmentFile: {
    select: { id: true, originalName: true, detectedMimeType: true, sizeBytes: true },
  },
} as const;

export function mapRawAssignmentRow(row: {
  id: string;
  classId: string;
  facultyId: string;
  courseCode: string;
  courseTitle: string;
  title: string;
  description: string;
  dueAt: Date;
  allowResubmission: boolean;
  allowLateSubmission: boolean;
  classSection: { departmentId: string };
  attachmentFile: {
    id: string;
    originalName: string;
    detectedMimeType: string;
    sizeBytes: number;
  } | null;
}): AssignmentRawRecord {
  return {
    id: row.id,
    classId: row.classId,
    departmentId: row.classSection.departmentId,
    facultyId: row.facultyId,
    courseCode: row.courseCode,
    courseTitle: row.courseTitle,
    title: row.title,
    description: row.description,
    dueAt: row.dueAt,
    allowResubmission: row.allowResubmission,
    allowLateSubmission: row.allowLateSubmission,
    attachmentFile: row.attachmentFile,
  };
}

export function mapAssignmentCommentsList(
  rows: readonly {
    readonly id: string;
    readonly assignmentId: string;
    readonly threadStudentId: string;
    readonly authorRole: string;
    readonly body: string;
    readonly createdAt: Date;
    readonly author: { readonly fullName: string };
  }[]
): readonly AssignmentCommentDto[] {
  return rows.map((row) => ({
    id: row.id,
    assignmentId: row.assignmentId,
    threadStudentId: row.threadStudentId,
    authorName: row.author.fullName,
    authorRole: row.authorRole === 'faculty' ? 'faculty' : 'student',
    body: row.body,
    visibility: 'private',
    createdAtIso: row.createdAt.toISOString(),
  }));
}
