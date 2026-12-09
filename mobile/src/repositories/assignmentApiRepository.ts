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
    readonly courseCode?: string;
    readonly courseTitle: string;
    readonly classCode: string;
    readonly slotType: string;
  }[];
}

/** Fetches faculty's distinct taught published courses for Create Assignment & Upload forms. */
export async function fetchFacultyCourseOptions(): Promise<readonly SelectOption<string>[]> {
  try {
    const res = await apiRequest<BackendMyTimetableResponse>('/api/v1/timetables/me');
    const unique = new Map<string, SelectOption<string>>();
    for (const slot of res.facultySlots ?? []) {
      if (slot.slotType.toUpperCase() === 'FREE') continue;
      const code = (slot.courseCode?.trim() || slot.courseTitle.trim()).slice(0, 32);
      if (!code || unique.has(code)) continue;
      unique.set(code, {
        label: slot.courseCode?.trim()
          ? `${slot.courseCode} · ${slot.classCode} (${slot.courseTitle})`
          : `${slot.courseTitle} · ${slot.classCode}`,
        value: code,
      });
    }
    return [...unique.values()];
  } catch {
    return [];
  }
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
    if (input.attachment?.uri) {
      const formData = new FormData();
      formData.append('title', input.title);
      formData.append('description', input.description);
      formData.append('dueAtIso', input.dueAtIso);
      formData.append('classOrCourseCode', input.classOrCourseCode);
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
        classOrCourseCode: input.classOrCourseCode,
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
