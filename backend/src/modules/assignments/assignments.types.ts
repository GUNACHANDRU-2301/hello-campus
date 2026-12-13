export interface FileSummaryDto {
  readonly fileId: string;
  readonly name: string;
  readonly sizeLabel: string;
  readonly mimeType: string;
  readonly downloadUrl: string;
}

export interface AssignmentDto {
  readonly id: string;
  readonly classId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly title: string;
  readonly description: string;
  readonly dueAtIso: string;
  readonly allowResubmission: boolean;
  readonly allowLateSubmission: boolean;
  readonly status: 'pending' | 'submitted' | 'graded' | 'overdue';
  readonly isLate: boolean;
  readonly scoreLabel?: string;
  readonly attachment: FileSummaryDto | null;
  readonly submittedAttachment: FileSummaryDto | null;
  readonly submittedAtIso?: string;
}

export interface FacultySubmissionDto {
  readonly submissionId: string;
  readonly assignmentId: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly rollNumber: string;
  readonly submittedAtIso?: string;
  readonly isLate: boolean;
  readonly attachmentName?: string;
  readonly attachmentDownloadUrl?: string;
  readonly status: 'pending' | 'submitted' | 'graded' | 'overdue';
  readonly scoreLabel?: string;
}

export interface AssignmentCommentDto {
  readonly id: string;
  readonly assignmentId: string;
  readonly threadStudentId: string;
  readonly authorName: string;
  readonly authorRole: 'student' | 'faculty';
  readonly body: string;
  readonly visibility: 'private';
  readonly createdAtIso: string;
}

export interface PendingReviewDto {
  readonly assignmentId: string;
  readonly classId: string;
  readonly classCode: string;
  readonly title: string;
  readonly pendingCount: number;
  readonly totalCount: number;
  readonly dueAtIso: string;
}

export interface UploadedFileTxInput {
  readonly originalName: string;
  readonly detectedMimeType: string;
  readonly extension: string;
  readonly storageProvider: string;
  readonly storageKey: string;
  readonly sizeBytes: number;
  readonly sha256: string;
}

export interface AssignmentRawRecord {
  readonly id: string;
  readonly classId: string;
  readonly departmentId: string;
  readonly facultyId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly title: string;
  readonly description: string;
  readonly dueAt: Date;
  readonly allowResubmission: boolean;
  readonly allowLateSubmission: boolean;
  readonly attachmentFile: {
    readonly id: string;
    readonly originalName: string;
    readonly detectedMimeType: string;
    readonly sizeBytes: number;
  } | null;
}

export interface SubmissionRawRecord {
  readonly id: string;
  readonly studentId: string;
  readonly submittedAt: Date;
  readonly isLate: boolean;
  readonly status: 'SUBMITTED' | 'GRADED';
  readonly scoreLabel: string | null;
  readonly attachmentFile: {
    readonly id: string;
    readonly storageKey: string;
    readonly originalName: string;
    readonly detectedMimeType: string;
    readonly sizeBytes: number;
  };
}

export interface CreateAssignmentTxInput {
  readonly classId: string;
  readonly facultyId: string;
  readonly actorUserId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly title: string;
  readonly description: string;
  readonly dueAt: Date;
  readonly allowResubmission: boolean;
  readonly allowLateSubmission: boolean;
  readonly file: UploadedFileTxInput | null;
}

export interface UpsertSubmissionTxInput {
  readonly assignmentId: string;
  readonly classId: string;
  readonly studentId: string;
  readonly actorUserId: string;
  readonly submittedAt: Date;
  readonly isLate: boolean;
  readonly file: UploadedFileTxInput;
}

export interface CreateCommentTxInput {
  readonly assignmentId: string;
  readonly classId: string;
  readonly threadStudentId: string;
  readonly actorUserId: string;
  readonly authorRole: 'student' | 'faculty';
  readonly body: string;
}
