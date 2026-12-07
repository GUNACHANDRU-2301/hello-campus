import type { TimetableConfigDto } from "../api/types";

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
