import type { PrismaClient } from '@prisma/client';

import { notifyAssignmentCreatedTx } from '../notifications/notifications.hooks';
import type { AssignmentCommentDto, AssignmentDto, UploadedFileTxInput } from './assignments.types';
import { mapAssignmentToDto } from './assignments.mappers';

const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 };

/** Creates assignment, optional brief StoredFile, and audit log inside one transaction. */
export async function createAssignmentInTx(
  prisma: PrismaClient,
  input: {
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
): Promise<AssignmentDto> {
  return prisma.$transaction(async (tx) => {
    const stored = input.file
      ? await tx.storedFile.create({
          data: {
            storageProvider: input.file.storageProvider,
            storageKey: input.file.storageKey,
            originalName: input.file.originalName,
            detectedMimeType: input.file.detectedMimeType,
            extension: input.file.extension,
            sizeBytes: input.file.sizeBytes,
            sha256: input.file.sha256,
            uploadedByUserId: input.actorUserId,
          },
        })
      : null;

    const created = await tx.assignment.create({
      data: {
        classId: input.classId,
        facultyId: input.facultyId,
        courseCode: input.courseCode,
        courseTitle: input.courseTitle,
        title: input.title,
        description: input.description,
        dueAt: input.dueAt,
        allowResubmission: input.allowResubmission,
        allowLateSubmission: input.allowLateSubmission,
        attachmentFileId: stored?.id ?? null,
      },
      include: {
        classSection: { select: { departmentId: true } },
        attachmentFile: {
          select: { id: true, originalName: true, detectedMimeType: true, sizeBytes: true },
        },
      },
    });

    await tx.academicContentAuditLog.create({
      data: {
        entityType: 'ASSIGNMENT',
        entityId: created.id,
        classId: input.classId,
        actorUserId: input.actorUserId,
        action: 'ASSIGNMENT_CREATED',
        summary: `Created assignment "${input.title}" for ${input.courseCode}`,
        metadata: { courseCode: input.courseCode, hasAttachment: Boolean(stored) },
      },
    });

    await notifyAssignmentCreatedTx(tx, {
      assignmentId: created.id,
      classId: input.classId,
      courseCode: input.courseCode,
      title: input.title,
      actorUserId: input.actorUserId,
    });

    return mapAssignmentToDto(
      { ...created, departmentId: created.classSection.departmentId },
      null
    );
  }, TX_OPTIONS);
}

/** Creates or replaces one student's assignment submission + audit log atomically. */
export async function upsertSubmissionInTx(
  prisma: PrismaClient,
  input: {
    readonly assignmentId: string;
    readonly classId: string;
    readonly studentId: string;
    readonly actorUserId: string;
    readonly submittedAt: Date;
    readonly isLate: boolean;
    readonly file: UploadedFileTxInput;
  }
): Promise<{ readonly dto: AssignmentDto; readonly replacedStorageKey: string | null }> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.assignmentSubmission.findUnique({
      where: {
        assignmentId_studentId: { assignmentId: input.assignmentId, studentId: input.studentId },
      },
      include: { attachmentFile: { select: { id: true, storageKey: true } } },
    });

    const newFile = await tx.storedFile.create({
      data: {
        storageProvider: input.file.storageProvider,
        storageKey: input.file.storageKey,
        originalName: input.file.originalName,
        detectedMimeType: input.file.detectedMimeType,
        extension: input.file.extension,
        sizeBytes: input.file.sizeBytes,
        sha256: input.file.sha256,
        uploadedByUserId: input.actorUserId,
      },
    });

    const submission = existing
      ? await tx.assignmentSubmission.update({
          where: { id: existing.id },
          data: {
            attachmentFileId: newFile.id,
            submittedAt: input.submittedAt,
            isLate: input.isLate,
            status: 'SUBMITTED',
          },
          include: { attachmentFile: true },
        })
      : await tx.assignmentSubmission.create({
          data: {
            assignmentId: input.assignmentId,
            studentId: input.studentId,
            attachmentFileId: newFile.id,
            submittedAt: input.submittedAt,
            isLate: input.isLate,
          },
          include: { attachmentFile: true },
        });

    if (existing) {
      await tx.storedFile.delete({ where: { id: existing.attachmentFileId } });
    }

    const assignment = await tx.assignment.findUniqueOrThrow({
      where: { id: input.assignmentId },
      include: {
        classSection: { select: { departmentId: true } },
        attachmentFile: {
          select: { id: true, originalName: true, detectedMimeType: true, sizeBytes: true },
        },
      },
    });

    const action = existing ? 'ASSIGNMENT_RESUBMITTED' : 'ASSIGNMENT_SUBMITTED';
    await tx.academicContentAuditLog.create({
      data: {
        entityType: 'ASSIGNMENT_SUBMISSION',
        entityId: submission.id,
        classId: input.classId,
        actorUserId: input.actorUserId,
        action,
        summary: `${action} by student for ${assignment.courseCode}`,
        metadata: { isLate: input.isLate, fileId: newFile.id },
      },
    });

    return {
      dto: mapAssignmentToDto(
        { ...assignment, departmentId: assignment.classSection.departmentId },
        submission,
        input.submittedAt
      ),
      replacedStorageKey: existing?.attachmentFile.storageKey ?? null,
    };
  });
}

/** Persists a private 1:1 student-faculty comment and audit record in one transaction. */
export async function createCommentInTx(
  prisma: PrismaClient,
  input: {
    readonly assignmentId: string;
    readonly classId: string;
    readonly threadStudentId: string;
    readonly actorUserId: string;
    readonly authorRole: 'student' | 'faculty';
    readonly body: string;
  }
): Promise<AssignmentCommentDto> {
  return prisma.$transaction(async (tx) => {
    const comment = await tx.assignmentComment.create({
      data: {
        assignmentId: input.assignmentId,
        threadStudentId: input.threadStudentId,
        authorUserId: input.actorUserId,
        authorRole: input.authorRole,
        visibility: 'private',
        body: input.body,
      },
      include: { author: { select: { fullName: true } } },
    });

    await tx.academicContentAuditLog.create({
      data: {
        entityType: 'ASSIGNMENT_COMMENT',
        entityId: comment.id,
        classId: input.classId,
        actorUserId: input.actorUserId,
        action: 'ASSIGNMENT_COMMENT_POSTED',
        summary: `Private ${input.authorRole} comment posted on assignment`,
        metadata: { assignmentId: input.assignmentId, threadStudentId: input.threadStudentId },
      },
    });

    return {
      id: comment.id,
      assignmentId: comment.assignmentId,
      threadStudentId: comment.threadStudentId,
      authorName: comment.author.fullName,
      authorRole: input.authorRole,
      body: comment.body,
      visibility: 'private',
      createdAtIso: comment.createdAt.toISOString(),
    };
  });
}
