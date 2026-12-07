import type { QueryClient } from "@tanstack/react-query";

import { type ApiErrorDetail, ApiHttpError } from "./apiClient";
import type { TimetableConfigDto } from "./types";

export function invalidateTimetableQueries(
  qc: QueryClient,
  classId: string,
  academicTerm: string,
): void {
  void qc.invalidateQueries({
    queryKey: ["timetable", "draft", classId, academicTerm],
  });
  void qc.invalidateQueries({
    queryKey: ["timetable", "published", classId, academicTerm],
  });
  void qc.invalidateQueries({ queryKey: ["timetable", "versions", classId] });
  void qc.invalidateQueries({ queryKey: ["timetable", "audits", classId] });
}

export function buildDefaultTimetableConfig(
  classId?: string,
): TimetableConfigDto {
  return {
    ...(classId ? { classId } : {}),
    dayOrderCycleLength: 6,
    periodsPerDay: 6,
    periods: [
      { periodNumber: 1, startTime: "09:00", endTime: "09:50" },
      { periodNumber: 2, startTime: "09:50", endTime: "10:40" },
      { periodNumber: 3, startTime: "10:40", endTime: "11:30" },
      { periodNumber: 4, startTime: "12:10", endTime: "13:00" },
      { periodNumber: 5, startTime: "13:00", endTime: "13:50" },
      { periodNumber: 6, startTime: "13:50", endTime: "14:40" },
    ],
    breaks: [
      {
        afterPeriod: 3,
        label: "Lunch",
        durationLabel: "40 min",
        startTime: "11:30",
        endTime: "12:10",
      },
    ],
  };
}

export function extractErrorState(err: unknown): {
  readonly message: string;
  readonly details: readonly ApiErrorDetail[];
} {
  if (err instanceof ApiHttpError) {
    return { message: err.message, details: err.details };
  }
  return {
    message: err instanceof Error ? err.message : "Operation failed",
    details: [],
  };
}

export function parseConflictCoords(
  details: readonly ApiErrorDetail[],
): ReadonlySet<string> {
  const keys = new Set<string>();
  for (const d of details) {
    const match = d.field?.match(/dayOrder:(\d+),period:(\d+)/);
    if (match) keys.add(`${match[1]}:${match[2]}`);
  }
  return keys;
}
