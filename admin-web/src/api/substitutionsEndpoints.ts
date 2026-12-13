import { webApiRequest } from "./apiClient";

export type SubstitutionStatusValue = "ACTIVE" | "CANCELLED";

export interface SubstitutionDto {
  readonly id: string;
  readonly timetableSlotId: string;
  readonly date: string;
  readonly classId: string;
  readonly classCode: string;
  readonly departmentId: string;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly courseTitle: string;
  readonly room: string;
  readonly originalFacultyId: string;
  readonly originalFacultyInitials: string;
  readonly originalFacultyName: string;
  readonly substituteFacultyId: string;
  readonly substituteFacultyInitials: string;
  readonly substituteFacultyName: string;
  readonly reason: string | null;
  readonly createdBy: string | null;
  readonly status: SubstitutionStatusValue;
  readonly cancelledAtIso: string | null;
  readonly createdAtIso: string;
}

export interface CreateSubstitutionPayload {
  readonly timetableSlotId: string;
  readonly date: string;
  readonly substituteFacultyId: string;
  readonly reason?: string;
}

export const substitutionsWebApi = {
  list: (filters?: {
    readonly classId?: string;
    readonly date?: string;
    readonly status?: SubstitutionStatusValue;
  }): Promise<readonly SubstitutionDto[]> => {
    const params = new URLSearchParams();
    if (filters?.classId) params.set("classId", filters.classId);
    if (filters?.date) params.set("date", filters.date);
    if (filters?.status) params.set("status", filters.status);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return webApiRequest<{ substitutions: SubstitutionDto[] }>(
      `/api/v1/substitutions${qs}`,
    ).then((r) => r.substitutions);
  },

  create: (payload: CreateSubstitutionPayload): Promise<SubstitutionDto> =>
    webApiRequest<{ substitution: SubstitutionDto }>("/api/v1/substitutions", {
      method: "POST",
      body: payload,
    }).then((r) => r.substitution),

  cancel: (substitutionId: string): Promise<SubstitutionDto> =>
    webApiRequest<{ substitution: SubstitutionDto }>(
      `/api/v1/substitutions/${substitutionId}`,
      { method: "DELETE" },
    ).then((r) => r.substitution),
};
