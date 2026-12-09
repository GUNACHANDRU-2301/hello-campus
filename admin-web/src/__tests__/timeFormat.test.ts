import { describe, expect, it } from "vitest";

import {
  computeDurationLabel,
  formatTime12h,
  formatTimeRange12h,
  generateQuickFillSchedule,
  II_MCA_PRESET_PARAMS,
  parseTime12hTo24h,
  to24hString,
  validateTimetableTimings,
} from "../api/timeFormat";

describe("12-hour AM/PM time formatting and parsing", () => {
  it.each([
    ["00:00", "12:00 AM"],
    ["00:05", "12:05 AM"],
    ["09:00", "9:00 AM"],
    ["11:59", "11:59 AM"],
    ["12:00", "12:00 PM"],
    ["12:30", "12:30 PM"],
    ["13:00", "1:00 PM"],
    ["13:05", "1:05 PM"],
    ["23:59", "11:59 PM"],
  ])("converts %s <-> %s accurately", (hhmm24, expected12h) => {
    expect(formatTime12h(hhmm24)).toBe(expected12h);
    expect(parseTime12hTo24h(expected12h)).toBe(hhmm24);
  });

  it("handles lowercase/spacing and rejects invalid 12h strings", () => {
    expect(parseTime12hTo24h(" 1:05 pm ")).toBe("13:05");
    expect(parseTime12hTo24h("12:00 am")).toBe("00:00");
    expect(parseTime12hTo24h("0:30 AM")).toBeNull();
    expect(parseTime12hTo24h("13:00 PM")).toBeNull();
    expect(parseTime12hTo24h("12:60 PM")).toBeNull();
    expect(parseTime12hTo24h("13:00")).toBeNull();
    expect(parseTime12hTo24h("")).toBeNull();
  });

  it("converts picker parts to canonical 24h HH:mm", () => {
    expect(to24hString(12, "00", "AM")).toBe("00:00");
    expect(to24hString(12, "30", "PM")).toBe("12:30");
    expect(to24hString(1, "05", "PM")).toBe("13:05");
    expect(to24hString(11, "59", "PM")).toBe("23:59");
  });

  it("computes break duration labels and 12h ranges strictly from start and end times", () => {
    expect(computeDurationLabel("11:30", "11:50")).toBe("20 min");
    expect(computeDurationLabel("11:30", "12:10")).toBe("40 min");
    expect(computeDurationLabel("12:10", "11:30")).toBe("");
    expect(formatTimeRange12h("11:30", "12:10")).toBe("11:30 AM–12:10 PM");
  });

  it("generates II MCA 7-period quick-fill schedule with break shift and P7=55m override", () => {
    const gen = generateQuickFillSchedule(II_MCA_PRESET_PARAMS);
    expect(gen.periods).toHaveLength(7);
    expect(gen.periods[0]).toEqual({
      periodNumber: 1,
      startTime: "09:00",
      endTime: "09:50",
    });
    expect(gen.periods[2]).toEqual({
      periodNumber: 3,
      startTime: "10:40",
      endTime: "11:30",
    });
    expect(gen.breaks).toEqual([
      {
        afterPeriod: 3,
        label: "Break",
        durationLabel: "20 min",
        startTime: "11:30",
        endTime: "11:50",
      },
    ]);
    expect(gen.periods[3]).toEqual({
      periodNumber: 4,
      startTime: "11:50",
      endTime: "12:40",
    });
    expect(gen.periods[6]).toEqual({
      periodNumber: 7,
      startTime: "14:20",
      endTime: "15:15",
    });
  });

  it("flags exact invalid period number and overlap errors", () => {
    const issue = validateTimetableTimings(
      [
        { periodNumber: 1, startTime: "09:00", endTime: "09:50" },
        { periodNumber: 2, startTime: "09:50", endTime: "10:40" },
        { periodNumber: 3, startTime: "10:40", endTime: "11:30" },
        { periodNumber: 4, startTime: "12:40", endTime: "11:50" },
      ],
      [],
    );
    expect(issue?.message).toBe("Period 4: start must be before end");
    expect(issue?.invalidPeriods.has(4)).toBe(true);
  });
});
