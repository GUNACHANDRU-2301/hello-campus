import { apiRequest } from '../api/apiClient';
import { appendPickedFileToFormData } from '../api/fileTransfer';
import type { SelectOption } from '../components';
import type {
  AssignmentAttachment,
  AssignmentCommentItem,
  AssignmentCommentVisibility,
  AssignmentItem,
  AssignmentRepository,
  CreateAssignmentInput,
  FacultySubmissionItem,
} from './types';
import { encodeFacultyTeachingTarget, parseFacultyTeachingTarget } from './teachingTarget';

interface BackendAssignmentListResponse {
  readonly assignments: readonly AssignmentItem[];
}
interface BackendSingleAssignmentResponse {
  readonly assignment: AssignmentItem;
}
interface BackendCommentsResponse {
  readonly comments: readonly AssignmentCommentItem[];
}
interface BackendSingleCommentResponse {
  readonly comment: AssignmentCommentItem;
}
interface BackendSubmissionsResponse {
  readonly submissions: readonly FacultySubmissionItem[];
}
interface BackendMyTimetableResponse {
  readonly facultySlots?: readonly {
    readonly classId: string;
    readonly courseCode?: string;
    readonly subjectTitle?: string;
    readonly courseTitle: string;
    readonly classCode: string;
    readonly slotType: string;
  }[];
}

/** Fetches faculty's distinct taught published courses for Create Assignment & Upload forms. */
export async function fetchFacultyCourseOptions(): Promise<readonly SelectOption<string>[]> {
  const res = await apiRequest<BackendMyTimetableResponse>('/api/v1/timetables/me');
  const unique = new Map<string, SelectOption<string>>();
  for (const slot of res.facultySlots ?? []) {
    if (slot.slotType.toUpperCase() === 'FREE') continue;
    const subjectTitle = (slot.subjectTitle ?? slot.courseTitle).trim();
    const value = encodeFacultyTeachingTarget({ classId: slot.classId, subjectTitle });
    if (!subjectTitle || unique.has(value)) continue;
    unique.set(value, {
      label: `${subjectTitle} · ${slot.classCode}`,
      value,
    });
  }
  return [...unique.values()];
}

/** Live Assignments repository backed by Phase B4b endpoints + multipart file uploads. */
export const realAssignmentRepository: AssignmentRepository = {
  async listAssignments(): Promise<readonly AssignmentItem[]> {
    const res = await apiRequest<BackendAssignmentListResponse>('/api/v1/assignments');
    return res.assignments;
  },

  async submitAssignment(
    assignmentId: string,
    attachment: AssignmentAttachment
  ): Promise<AssignmentItem> {
    const formData = new FormData();
    appendPickedFileToFormData(formData, 'file', attachment);
    const res = await apiRequest<BackendSingleAssignmentResponse>(
      `/api/v1/assignments/${encodeURIComponent(assignmentId)}/submit`,
      { method: 'POST', body: formData }
    );
    return res.assignment;
  },

  async listComments(
    assignmentId: string,
    studentId?: string
  ): Promise<readonly AssignmentCommentItem[]> {
    const query = studentId ? `?studentId=${encodeURIComponent(studentId)}` : '';
    const res = await apiRequest<BackendCommentsResponse>(
      `/api/v1/assignments/${encodeURIComponent(assignmentId)}/comments${query}`
    );
    return res.comments;
  },

  async postComment(
    assignmentId: string,
    input: {
      readonly body: string;
      readonly studentId?: string;
      readonly visibility?: AssignmentCommentVisibility;
    }
  ): Promise<AssignmentCommentItem> {
    const res = await apiRequest<BackendSingleCommentResponse>(
      `/api/v1/assignments/${encodeURIComponent(assignmentId)}/comments`,
      { method: 'POST', body: input }
    );
    return res.comment;
  },

  async createAssignment(input: CreateAssignmentInput): Promise<AssignmentItem> {
    const parsed = parseFacultyTeachingTarget(input.classOrCourseCode ?? '');
    const target =
      input.classId && input.subjectTitle
        ? { classId: input.classId, subjectTitle: input.subjectTitle }
        : parsed
          ? parsed
          : { classOrCourseCode: input.classOrCourseCode };
    if (input.attachment?.uri) {
      const formData = new FormData();
      formData.append('title', input.title);
      formData.append('description', input.description);
      formData.append('dueAtIso', input.dueAtIso);
      Object.entries(target).forEach(([key, value]) => {
        if (value) formData.append(key, value);
      });
      appendPickedFileToFormData(formData, 'file', input.attachment);
      const res = await apiRequest<BackendSingleAssignmentResponse>('/api/v1/assignments', {
        method: 'POST',
        body: formData,
      });
      return res.assignment;
    }

    const res = await apiRequest<BackendSingleAssignmentResponse>('/api/v1/assignments', {
      method: 'POST',
      body: {
        title: input.title,
        description: input.description,
        dueAtIso: input.dueAtIso,
        ...target,
      },
    });
    return res.assignment;
  },

  async listSubmissions(assignmentId: string): Promise<readonly FacultySubmissionItem[]> {
    const res = await apiRequest<BackendSubmissionsResponse>(
      `/api/v1/assignments/${encodeURIComponent(assignmentId)}/submissions`
    );
    return res.submissions;
  },

  listCourseOptions: fetchFacultyCourseOptions,
};
