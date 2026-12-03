import { AttendanceStatus } from '@prisma/client';

import {
  computeEditWindowDeadline,
  computeStudentAttendanceSummary,
  formatSessionPeriodLabel,
  isAttendedStatus,
  isWithinAttendanceEditWindow,
  toApiAttendanceStatus,
  toDbAttendanceStatus,
} from '../../src/modules/attendance/attendance.helpers';

describe('Attendance Pure Helpers', () => {
  it('computes overall and per-subject percentages with LATE and ON_DUTY counted as attended', () => {
    const summary = computeStudentAttendanceSummary(
      [
        { courseCode: 'CS101', courseTitle: 'Algorithms', status: AttendanceStatus.PRESENT },
        { courseCode: 'CS101', courseTitle: 'Algorithms', status: AttendanceStatus.LATE },
        { courseCode: 'CS101', courseTitle: 'Algorithms', status: AttendanceStatus.ON_DUTY },
        { courseCode: 'CS101', courseTitle: 'Algorithms', status: AttendanceStatus.ABSENT },
        { courseCode: 'CS102L', courseTitle: 'Systems Lab', status: AttendanceStatus.PRESENT },
        { courseCode: 'CS102L', courseTitle: 'Systems Lab', status: AttendanceStatus.ABSENT },
        { courseCode: 'CS102L', courseTitle: 'Systems Lab', status: AttendanceStatus.ABSENT },
      ],
      75
    );

    expect(summary.totalAttended).toBe(4);
    expect(summary.totalConducted).toBe(7);
    expect(summary.overallPercentage).toBe(57);
    expect(summary.thresholdPercent).toBe(75);
    expect(summary.subjects).toEqual([
      {
        courseCode: 'CS101',
        courseTitle: 'Algorithms',
        attendedClasses: 3,
        totalClasses: 4,
        percentage: 75,
      },
      {
        courseCode: 'CS102L',
        courseTitle: 'Systems Lab',
        attendedClasses: 1,
        totalClasses: 3,
        percentage: 33,
      },
    ]);
  });

  it('returns zero percentages when a student has zero attendance records', () => {
    expect(computeStudentAttendanceSummary([], 75)).toEqual({
      overallPercentage: 0,
      totalAttended: 0,
      totalConducted: 0,
      thresholdPercent: 75,
      subjects: [],
    });
  });

  it('enforces exact 24-hour edit window cutoff boundary', () => {
    const submittedAt = new Date('2026-12-01T09:00:00.000Z');
    const deadline = computeEditWindowDeadline(submittedAt, 24);
    expect(deadline.toISOString()).toBe('2026-12-02T09:00:00.000Z');

    expect(isWithinAttendanceEditWindow(deadline, new Date('2026-12-02T09:00:00.000Z'))).toBe(true);
    expect(isWithinAttendanceEditWindow(deadline, new Date('2026-12-02T09:00:00.001Z'))).toBe(
      false
    );
  });

  it('maps attendance statuses and builds readable period labels', () => {
    expect(isAttendedStatus(AttendanceStatus.PRESENT)).toBe(true);
    expect(isAttendedStatus(AttendanceStatus.LATE)).toBe(true);
    expect(isAttendedStatus(AttendanceStatus.ON_DUTY)).toBe(true);
    expect(isAttendedStatus(AttendanceStatus.ABSENT)).toBe(false);

    expect(toDbAttendanceStatus('onDuty')).toBe(AttendanceStatus.ON_DUTY);
    expect(toApiAttendanceStatus(AttendanceStatus.ON_DUTY)).toBe('onDuty');
    expect(formatSessionPeriodLabel(2, 2, 'CS-A')).toBe('Periods 2-3 · CS-A');
    expect(formatSessionPeriodLabel(1, 1, 'CS-A')).toBe('Period 1 · CS-A');
  });
});
