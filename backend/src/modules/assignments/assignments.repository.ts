import type { PrismaClient } from '@prisma/client';

import { findPublishedTeachingTargetsForFaculty } from '../materials/materials.repository';
import type { FacultyCourseTarget } from '../materials/materials.types';
import {
  ASSIGNMENT_RAW_INCLUDE,
  mapAssignmentCommentsList,
  mapClassSubmissionsList,
  mapRawAssignmentRow,
} from './assignments.mappers';
import {
  createAssignmentInTx,
  createCommentInTx,
  upsertSubmissionInTx,
} from './assignments.mutations';
import type {
  AssignmentCommentDto,
  AssignmentDto,
  AssignmentRawRecord,
  CreateAssignmentTxInput,
  CreateCommentTxInput,
  FacultySubmissionDto,
  PendingReviewDto,
  SubmissionRawRecord,
  UpsertSubmissionTxInput,
} from './assignments.types';

export interface AssignmentsRepository {
  findStudentProfile(userId: string): Promise<{
    readonly id: string;
    readonly classId: string;
    readonly departmentId: string;
  } | null>;
  findFacultyProfileId(userId: string): Promise<string | null>;
  findFacultyTeachingTargets(
    facultyId: string,
    courseCode: string,
    classId?: string
  ): Promise<readonly FacultyCourseTarget[]>;
  findAssignmentById(assignmentId: string): Promise<AssignmentRawRecord | null>;
  findSubmission(assignmentId: string, studentId: string): Promise<SubmissionRawRecord | null>;
  listStudentAssignments(
    classId: string,
    studentId: string
  ): Promise<
    readonly { assignment: AssignmentRawRecord; submission: SubmissionRawRecord | null }[]
  >;
  listFacultyAssignments(facultyId: string): Promise<readonly AssignmentRawRecord[]>;
  listDepartmentAssignments(
    departmentIds: readonly string[] | null
  ): Promise<readonly AssignmentRawRecord[]>;
  listAssignmentSubmissions(
    assignmentId: string,
    classId: string
  ): Promise<readonly FacultySubmissionDto[]>;
  listPendingReviewsForFaculty(facultyId: string): Promise<readonly PendingReviewDto[]>;
  isStudentEnrolledInClass(studentId: string, classId: string): Promise<boolean>;
  resolveSingleStudentForThread(assignmentId: string, classId: string): Promise<string | null>;
  listCommentsForThread(
    assignmentId: string,
    threadStudentId?: string
  ): Promise<readonly AssignmentCommentDto[]>;
  createAssignmentInTx(input: CreateAssignmentTxInput): Promise<AssignmentDto>;
  upsertSubmissionInTx(
    input: UpsertSubmissionTxInput
  ): Promise<{ readonly dto: AssignmentDto; readonly replacedStorageKey: string | null }>;
  createCommentInTx(input: CreateCommentTxInput): Promise<AssignmentCommentDto>;
}

/** Prisma repository backing assignments, single-per-student submissions, and private threads. */
export function createAssignmentsRepository(prisma: PrismaClient): AssignmentsRepository {
  return {
    findStudentProfile(userId) {
      return prisma.studentProfile.findUnique({
        where: { userId },
        select: { id: true, classId: true, departmentId: true },
      });
    },

    async findFacultyProfileId(userId) {
      const fac = await prisma.facultyProfile.findUnique({
        where: { userId },
        select: { id: true },
      });
      return fac?.id ?? null;
    },

    findFacultyTeachingTargets(facultyId, courseCode, classId) {
      return findPublishedTeachingTargetsForFaculty(prisma, facultyId, courseCode, classId);
    },

    async findAssignmentById(assignmentId) {
      const row = await prisma.assignment.findUnique({
        where: { id: assignmentId },
        include: ASSIGNMENT_RAW_INCLUDE,
      });
      return row ? mapRawAssignmentRow(row) : null;
    },

    findSubmission(assignmentId, studentId) {
      return prisma.assignmentSubmission.findUnique({
        where: { assignmentId_studentId: { assignmentId, studentId } },
        include: { attachmentFile: true },
      });
    },

    async listStudentAssignments(classId, studentId) {
      const rows = await prisma.assignment.findMany({
        where: { classId },
        include: {
          ...ASSIGNMENT_RAW_INCLUDE,
          submissions: {
            where: { studentId },
            include: { attachmentFile: true },
          },
        },
        orderBy: { dueAt: 'asc' },
      });
      return rows.map((row) => ({
        assignment: mapRawAssignmentRow(row),
        submission: row.submissions[0] ?? null,
      }));
    },

    async listFacultyAssignments(facultyId) {
      const rows = await prisma.assignment.findMany({
        where: { facultyId },
        include: ASSIGNMENT_RAW_INCLUDE,
        orderBy: { createdAt: 'desc' },
      });
      return rows.map(mapRawAssignmentRow);
    },

    async listDepartmentAssignments(departmentIds) {
      const rows = await prisma.assignment.findMany({
        where: departmentIds
          ? { classSection: { departmentId: { in: [...departmentIds] } } }
          : undefined,
        include: ASSIGNMENT_RAW_INCLUDE,
        orderBy: { createdAt: 'desc' },
      });
      return rows.map(mapRawAssignmentRow);
    },

    async listAssignmentSubmissions(assignmentId, classId) {
      const assignment = await prisma.assignment.findUniqueOrThrow({
        where: { id: assignmentId },
        select: { dueAt: true },
      });
      const students = await prisma.studentProfile.findMany({
        where: { classId },
        select: {
          id: true,
          rollNumber: true,
          user: { select: { fullName: true } },
          assignmentSubmissions: {
            where: { assignmentId },
            include: { attachmentFile: { select: { id: true, originalName: true } } },
          },
        },
        orderBy: { rollNumber: 'asc' },
      });
      return mapClassSubmissionsList(assignmentId, assignment.dueAt, students);
    },

    async listPendingReviewsForFaculty(facultyId) {
      const assignments = await prisma.assignment.findMany({
        where: { facultyId },
        select: {
          id: true,
          classId: true,
          title: true,
          dueAt: true,
          classSection: { select: { code: true, _count: { select: { students: true } } } },
        },
        orderBy: { dueAt: 'asc' },
      });
      if (assignments.length === 0) return [];
      const pendingCounts = await prisma.assignmentSubmission.groupBy({
        by: ['assignmentId'],
        where: { status: 'SUBMITTED', assignmentId: { in: assignments.map((a) => a.id) } },
        _count: { _all: true },
      });
      const countsByAssignment = new Map(
        pendingCounts.map((row) => [row.assignmentId, row._count._all])
      );
      return assignments
        .map((assignment) => ({
          assignmentId: assignment.id,
          classId: assignment.classId,
          classCode: assignment.classSection.code,
          title: assignment.title,
          pendingCount: countsByAssignment.get(assignment.id) ?? 0,
          totalCount: assignment.classSection._count.students,
          dueAtIso: assignment.dueAt.toISOString(),
        }))
        .filter((review) => review.pendingCount > 0);
    },

    async isStudentEnrolledInClass(studentId, classId) {
      const row = await prisma.studentProfile.findFirst({
        where: { id: studentId, classId },
        select: { id: true },
      });
      return Boolean(row);
    },

    async resolveSingleStudentForThread(assignmentId, classId) {
      const latestComment = await prisma.assignmentComment.findFirst({
        where: { assignmentId },
        orderBy: { createdAt: 'desc' },
        select: { threadStudentId: true },
      });
      if (latestComment) return latestComment.threadStudentId;

      const latestSub = await prisma.assignmentSubmission.findFirst({
        where: { assignmentId },
        orderBy: { submittedAt: 'desc' },
        select: { studentId: true },
      });
      if (latestSub) return latestSub.studentId;

      const students = await prisma.studentProfile.findMany({
        where: { classId },
        select: { id: true },
        take: 2,
      });
      return students.length === 1 ? students[0]!.id : null;
    },

    async listCommentsForThread(assignmentId, threadStudentId) {
      const rows = await prisma.assignmentComment.findMany({
        where: {
          assignmentId,
          ...(threadStudentId ? { threadStudentId } : {}),
        },
        include: { author: { select: { fullName: true } } },
        orderBy: { createdAt: 'asc' },
      });
      return mapAssignmentCommentsList(rows);
    },

    createAssignmentInTx: (input) => createAssignmentInTx(prisma, input),
    upsertSubmissionInTx: (input) => upsertSubmissionInTx(prisma, input),
    createCommentInTx: (input) => createCommentInTx(prisma, input),
  };
}
