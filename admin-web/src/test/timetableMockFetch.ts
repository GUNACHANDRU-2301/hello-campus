import { vi } from "vitest";

import type {
  TimetableAuditDto,
  TimetableConfigDto,
  TimetableRecordDto,
  TimetableVersionSummaryDto,
} from "../api/types";
import { HOD_USER, jsonRes, parseBody, urlFromInput } from "./portalFixtures";

export function createTimetableMockFetch(seed?: {
  readonly config?: TimetableConfigDto | null;
  readonly published?: TimetableRecordDto | null;
  readonly audits?: readonly TimetableAuditDto[];
  readonly failFirstDraftSave?: boolean;
}) {
  const failFirstDraftSave = seed?.failFirstDraftSave ?? true;
  let storedConfig: TimetableConfigDto | null = seed?.config ?? null;
  let storedDraft: TimetableRecordDto | null = null;
  let storedPublished: TimetableRecordDto | null = seed?.published ?? null;
  let draftSaveAttempts = 0;
  const versions: TimetableVersionSummaryDto[] = [];
  const audits: TimetableAuditDto[] = [...(seed?.audits ?? [])];

  return vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = urlFromInput(input);
    const method = init?.method ?? "GET";

    if (url.endsWith("/api/v1/departments"))
      return Promise.resolve(
        jsonRes(200, {
          departments: [
            { id: "dept-cs", code: "CS", name: "CS", isActive: true },
          ],
        }),
      );
    if (url.endsWith("/api/v1/classes"))
      return Promise.resolve(
        jsonRes(200, {
          classes: [
            {
              id: "cls-csa",
              departmentId: "dept-cs",
              departmentCode: "CS",
              code: "CS-A",
              name: "CS Section A",
              academicBatch: "2026",
              semester: 2,
              isActive: true,
            },
          ],
        }),
      );
    if (url.endsWith("/api/v1/users"))
      return Promise.resolve(
        jsonRes(200, {
          users: [
            {
              id: "u-f1",
              email: "f1@campus.edu",
              fullName: "Prof. Alex Rivera",
              isActive: true,
              roles: ["FACULTY"],
              faculty: {
                id: "fac-1",
                staffId: "FAC01",
                initials: "AR",
                departmentIds: ["dept-cs"],
              },
            },
            {
              id: "u-f2",
              email: "f2@campus.edu",
              fullName: "Prof. Priya Nair",
              isActive: true,
              roles: ["FACULTY"],
              faculty: {
                id: "fac-2",
                staffId: "FAC02",
                initials: "PN",
                departmentIds: ["dept-cs"],
              },
            },
          ],
        }),
      );
    if (url.endsWith("/api/v1/roles"))
      return Promise.resolve(jsonRes(200, { roles: [] }));
    if (url.endsWith("/api/v1/timetables/classes/cls-csa/versions"))
      return Promise.resolve(jsonRes(200, { versions }));
    if (
      url.endsWith("/api/v1/timetables/classes/cls-csa/config") &&
      method === "GET"
    )
      return Promise.resolve(
        storedConfig
          ? jsonRes(200, { config: storedConfig })
          : jsonRes(404, { error: { code: "NOT_FOUND", message: "Missing" } }),
      );
    if (
      url.endsWith("/api/v1/timetables/classes/cls-csa/config") &&
      method === "PUT"
    ) {
      const body = parseBody<{
        dayOrderCycleLength: number;
        periodsPerDay: number;
        periods: TimetableConfigDto["periods"];
        breaks: TimetableConfigDto["breaks"];
      }>(init);
      storedConfig = { id: "cfg-1", classId: "cls-csa", ...body };
      return Promise.resolve(jsonRes(200, { config: storedConfig }));
    }
    if (
      url.includes("/api/v1/timetables/classes/cls-csa/draft") &&
      method === "GET"
    )
      return Promise.resolve(jsonRes(200, { draft: storedDraft }));
    if (
      url.includes("/api/v1/timetables/classes/cls-csa/draft") &&
      method === "PUT"
    ) {
      draftSaveAttempts += 1;
      if (failFirstDraftSave && draftSaveAttempts === 1) {
        return Promise.resolve(
          jsonRes(409, {
            error: {
              code: "CONFLICT",
              message: "Faculty timetable conflict detected",
              details: [
                {
                  field: "dayOrder:1,period:1",
                  message:
                    "Faculty AR conflict on Day 1 periods P1-P2 (already assigned to CS-B P1-P2)",
                },
              ],
            },
          }),
        );
      }
      const body = parseBody<{
        academicTerm: string;
        slots: Array<{
          dayOrder: number;
          periodNumber: number;
          periodSpan: number;
          slotType: "PRACTICAL";
          courseTitle: string;
          room: string;
          batchOrSection: string | null;
          facultyIds: string[];
        }>;
      }>(init);
      storedDraft = {
        id: "tt-draft-1",
        classId: "cls-csa",
        academicTerm: body.academicTerm,
        version: 1,
        status: "DRAFT",
        publishedAt: null,
        slots: body.slots.map((s, idx) => ({
          id: `slot-${idx + 1}`,
          dayOrder: s.dayOrder,
          periodNumber: s.periodNumber,
          periodSpan: s.periodSpan,
          slotType: s.slotType,
          courseTitle: s.courseTitle,
          room: s.room,
          batchOrSection: s.batchOrSection ?? null,
          faculty: s.facultyIds.map((fid) => ({
            facultyId: fid,
            initials: fid === "fac-1" ? "AR" : "PN",
            fullName:
              fid === "fac-1" ? "Prof. Alex Rivera" : "Prof. Priya Nair",
          })),
        })),
      };
      return Promise.resolve(jsonRes(200, { draft: storedDraft }));
    }
    if (
      url.endsWith("/api/v1/timetables/tt-draft-1/publish") &&
      method === "POST"
    ) {
      storedPublished = {
        ...storedDraft!,
        status: "PUBLISHED",
        publishedAt: "2026-12-07T07:10:00.000Z",
      };
      storedDraft = null;
      audits.unshift({
        id: "aud-pub",
        timetableId: storedPublished.id,
        classId: "cls-csa",
        actorUserId: HOD_USER.id,
        actorName: HOD_USER.fullName,
        action: "TIMETABLE_PUBLISHED",
        summary: "Published timetable v1",
        createdAt: "2026-12-07T07:10:00.000Z",
      });
      return Promise.resolve(jsonRes(200, { timetable: storedPublished }));
    }
    if (url.endsWith("/api/v1/timetables/classes/cls-csa/audit"))
      return Promise.resolve(jsonRes(200, { audits }));
    if (url.includes("/api/v1/timetables/classes/cls-csa"))
      return Promise.resolve(
        jsonRes(200, { config: storedConfig, timetable: storedPublished }),
      );
    return Promise.resolve(jsonRes(200, {}));
  });
}
