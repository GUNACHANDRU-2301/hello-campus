import type { SelectOption } from '../../components';
import type {
  AssignmentCommentItem,
  AssignmentItem,
  FacultySubmissionItem,
} from '../../repositories/types';

export const ASSIGNMENTS_DEV_SAMPLE_MARKER = 'ASSIGNMENTS_DEV_SAMPLE_MARKER';

export interface StudentAssignmentsSamplePayload {
  readonly assignments: readonly AssignmentItem[];
  readonly commentsByAssignment: Record<string, readonly AssignmentCommentItem[]>;
}

export interface FacultyAssignmentsSamplePayload {
  readonly classOptions: readonly SelectOption<string>[];
  readonly assignments: readonly AssignmentItem[];
  readonly submissionsByAssignment: Record<string, readonly FacultySubmissionItem[]>;
  readonly commentsByAssignment: Record<string, readonly AssignmentCommentItem[]>;
}

function futureIso(hoursFromNow: number): string {
  return new Date(Date.now() + hoursFromNow * 60 * 60 * 1000).toISOString();
}

/**
 * Returns dev-only generic Student Assignments sample data ONLY when `__DEV__` is true.
 * Excluded from release bundles via guarded require.
 */
export function getDevStudentAssignmentsSample(): StudentAssignmentsSamplePayload | null {
  if (!__DEV__) {
    return null;
  }

  const assignments: readonly AssignmentItem[] = [
    {
      id: `${ASSIGNMENTS_DEV_SAMPLE_MARKER}-a1`,
      courseCode: 'SUB101',
      courseTitle: 'Subject A',
      title: 'Sample Assignment 1',
      description: 'Complete exercises 1–5 and upload a single PDF summary for dev UI preview.',
      dueAtIso: futureIso(50),
      status: 'pending',
      attachment: { name: 'SubjectA_Prompt.pdf', sizeLabel: '420 KB' },
    },
    {
      id: `${ASSIGNMENTS_DEV_SAMPLE_MARKER}-a2`,
      courseCode: 'SUB102',
      courseTitle: 'Subject B',
      title: 'Sample Assignment 2',
      description: 'Submit lab verification diagrams with sample test cases.',
      dueAtIso: futureIso(96),
      status: 'submitted',
      submittedAtIso: futureIso(-4),
      submittedAttachment: { name: 'Student_Work_Sample.pdf', sizeLabel: '1.1 MB' },
    },
    {
      id: `${ASSIGNMENTS_DEV_SAMPLE_MARKER}-a3`,
      courseCode: 'SUB103',
      courseTitle: 'Subject C Lab',
      title: 'Sample Assignment 3',
      description: 'Submit benchmark tables and short reflection notes.',
      dueAtIso: futureIso(-30),
      status: 'overdue',
    },
    {
      id: `${ASSIGNMENTS_DEV_SAMPLE_MARKER}-a4`,
      courseCode: 'SUB104',
      courseTitle: 'Subject D',
      title: 'Sample Assignment 4',
      description: 'Reviewed sample worksheet with feedback notes.',
      dueAtIso: futureIso(-120),
      status: 'graded',
      scoreLabel: '18 / 20',
      submittedAtIso: futureIso(-125),
      submittedAttachment: { name: 'Worksheet_Final.pdf', sizeLabel: '860 KB' },
    },
  ];

  const commentsByAssignment: Record<string, readonly AssignmentCommentItem[]> = {
    [assignments[0]!.id]: [
      {
        id: 'c-1',
        assignmentId: assignments[0]!.id,
        authorName: 'Faculty 1',
        authorRole: 'faculty',
        body: 'Sample note: include both diagram pages in one PDF.',
        visibility: 'classWide',
        createdAtIso: futureIso(-5),
      },
      {
        id: 'c-2',
        assignmentId: assignments[0]!.id,
        authorName: 'Student 1',
        authorRole: 'student',
        body: 'Sample question: should reference tables be appended at the end?',
        visibility: 'private',
        createdAtIso: futureIso(-2),
      },
    ],
  };

  return { assignments, commentsByAssignment };
}

/**
 * Returns dev-only generic Faculty Assignments sample data ONLY when `__DEV__` is true.
 * Excluded from release bundles via guarded require.
 */
export function getDevFacultyAssignmentsSample(): FacultyAssignmentsSamplePayload | null {
  if (!__DEV__) {
    return null;
  }

  const studentSample = getDevStudentAssignmentsSample();
  const assignments = studentSample?.assignments ?? [];

  const classOptions: readonly SelectOption<string>[] = [
    { label: 'SUB101 · Subject A (Class A)', value: 'SUB101', subtitle: 'Batch A' },
    { label: 'SUB102 · Subject B (Class B)', value: 'SUB102', subtitle: 'Batch B' },
    { label: 'SUB103 · Subject C Lab', value: 'SUB103', subtitle: 'Lab 1' },
  ];

  const submissionsByAssignment: Record<string, readonly FacultySubmissionItem[]> = {
    [assignments[0]!.id]: [
      {
        submissionId: 'sub-1',
        assignmentId: assignments[0]!.id,
        studentName: 'Student 1',
        rollNumber: 'ROLL001',
        status: 'submitted',
        attachmentName: 'ROLL001_Work.pdf',
        submittedAtIso: futureIso(-3),
      },
      {
        submissionId: 'sub-2',
        assignmentId: assignments[0]!.id,
        studentName: 'Student 2',
        rollNumber: 'ROLL002',
        status: 'pending',
      },
      {
        submissionId: 'sub-3',
        assignmentId: assignments[0]!.id,
        studentName: 'Student 3',
        rollNumber: 'ROLL003',
        status: 'graded',
        attachmentName: 'ROLL003_Work.pdf',
        scoreLabel: '19 / 20',
        submittedAtIso: futureIso(-8),
      },
    ],
  };

  return {
    classOptions,
    assignments,
    submissionsByAssignment,
    commentsByAssignment: studentSample?.commentsByAssignment ?? {},
  };
}
