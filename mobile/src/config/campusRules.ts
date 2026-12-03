/**
 * Single centralized configuration for all academic and campus business rules.
 * There is no second academic config anywhere in the codebase; screens and
 * components must read these values rather than hardcoding defaults.
 *
 * TEMPORARY - from I MCA Even 2025 timetable, confirm if college-wide.
 */
export interface TimetableBreakRule {
  /** 1-based period number after which this break occurs. */
  readonly afterPeriod: number;
  readonly label: string;
  readonly durationLabel: string;
  readonly startTime: string;
  readonly endTime: string;
}

export interface PeriodTimeRule {
  readonly periodNumber: number;
  readonly startTime: string;
  readonly endTime: string;
}

export interface CampusRulesConfig {
  /** Default number of days in the rotating Day Order cycle (6 typical, sometimes 5). */
  readonly dayOrderCycleLength: number;
  /** Number of class periods per instructional day (TEMPORARY - from I MCA Even 2025 timetable, confirm if college-wide). */
  readonly periodsPerDay: number;
  /** Duration of each instructional period in minutes (TEMPORARY - from I MCA Even 2025 timetable, confirm if college-wide). */
  readonly periodLengthMinutes: number;
  /** Official start/end times per period (TEMPORARY - from I MCA Even 2025 timetable, confirm if college-wide). */
  readonly periodTimes: readonly PeriodTimeRule[];
  /** Scheduled breaks inserted after specific periods; empty-safe (TEMPORARY - from I MCA Even 2025 timetable, confirm if college-wide). */
  readonly breakAfterPeriods: readonly TimetableBreakRule[];
  /** Percentage threshold below which low-attendance warnings appear. */
  readonly lowAttendanceThresholdPercent: number;
  /** Hours after a session ends during which faculty may edit attendance. */
  readonly attendanceEditWindowHours: number;
  /** Policy for Admin role logins on mobile. */
  readonly adminMobilePolicy: 'web_portal_only';
  /** Official message/label shown to Admin users on mobile. */
  readonly adminWebPortalLabel: string;
}

export const CAMPUS_RULES: CampusRulesConfig = {
  dayOrderCycleLength: 6,
  periodsPerDay: 6,
  periodLengthMinutes: 50,
  // TEMPORARY - from I MCA Even 2025 timetable, confirm if college-wide
  periodTimes: [
    { periodNumber: 1, startTime: '09:00', endTime: '09:50' },
    { periodNumber: 2, startTime: '09:50', endTime: '10:40' },
    { periodNumber: 3, startTime: '10:40', endTime: '11:30' },
    { periodNumber: 4, startTime: '11:50', endTime: '12:40' },
    { periodNumber: 5, startTime: '12:40', endTime: '13:30' },
    { periodNumber: 6, startTime: '13:30', endTime: '14:20' },
  ],
  // TEMPORARY - from I MCA Even 2025 timetable, confirm if college-wide
  breakAfterPeriods: [
    {
      afterPeriod: 3,
      label: 'Lunch',
      durationLabel: '20 min',
      startTime: '11:30',
      endTime: '11:50',
    },
  ],
  lowAttendanceThresholdPercent: 75,
  attendanceEditWindowHours: 24,
  adminMobilePolicy: 'web_portal_only',
  adminWebPortalLabel: 'Please use the web portal',
};

/** Generate dynamic Day Order labels for any configured cycle length (e.g. 5 or 6). */
export function getDayOrderLabels(
  cycleLength: number = CAMPUS_RULES.dayOrderCycleLength
): readonly string[] {
  const safeLength = Math.max(1, Math.floor(cycleLength));
  return Array.from({ length: safeLength }, (_, index) => `Day ${index + 1}`);
}
