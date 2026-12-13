import { rankLowAttendanceCandidates } from '../../src/modules/attendance/attendance.lowAttendance';
import type { LowAttendanceCandidate } from '../../src/modules/attendance/attendance.types';

function candidate(
  rollNumber: string,
  attendedCount: number,
  totalCount: number
): LowAttendanceCandidate {
  return {
    studentId: rollNumber,
    rollNumber,
    fullName: rollNumber,
    classId: 'class-a',
    classCode: 'A1',
    subjectTitle: 'Algorithms',
    attendedCount,
    totalCount,
  };
}

describe('Low attendance ranking', () => {
  it('uses the configured strict threshold, excludes unmarked rows, and returns counts', () => {
    expect(
      rankLowAttendanceCandidates([
        candidate('below', 2, 3),
        candidate('at-threshold', 3, 4),
        candidate('unmarked', 0, 0),
      ])
    ).toEqual([
      {
        ...candidate('below', 2, 3),
        attendancePercent: 67,
        thresholdPercent: 75,
      },
    ]);
  });

  it('returns at most 20 students ordered by ascending attendance ratio', () => {
    const candidates = Array.from({ length: 22 }, (_, index) =>
      candidate(`student-${index}`, index, 100)
    );
    const result = rankLowAttendanceCandidates(candidates);
    expect(result).toHaveLength(20);
    expect(result[0]?.attendancePercent).toBe(0);
    expect(result[19]?.attendancePercent).toBe(19);
  });
});
