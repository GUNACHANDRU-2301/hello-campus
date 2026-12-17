import { ValidationError } from '../../src/errors/AppError';
import {
  detectFacultyConflicts,
  periodsOverlap,
  validateDraftSlotsAgainstConfig,
} from '../../src/modules/timetables/conflictDetector';

describe('Timetable conflict & span validator', () => {
  it('checks period interval overlap accurately including multi-period spans', () => {
    expect(periodsOverlap(1, 1, 2, 1)).toBe(false);
    expect(periodsOverlap(2, 2, 3, 2)).toBe(true); // P2-P3 vs P3-P4
    expect(periodsOverlap(2, 2, 4, 1)).toBe(false); // P2-P3 vs P4
    expect(periodsOverlap(1, 3, 2, 1)).toBe(true); // P1-P3 contains P2
  });

  it('rejects out-of-bounds slots, FREE slots with faculty, and intra-class overlaps', () => {
    const cfg = { dayOrderCycleLength: 6, periodsPerDay: 6 };

    expect(() =>
      validateDraftSlotsAgainstConfig(
        [
          {
            dayOrder: 1,
            periodNumber: 5,
            periodSpan: 3,
            slotType: 'PRACTICAL',
            courseTitle: 'Lab',
            room: 'L1',
            facultyIds: [],
          },
        ],
        cfg
      )
    ).toThrow(/exceeds periodsPerDay/);

    expect(() =>
      validateDraftSlotsAgainstConfig(
        [
          {
            dayOrder: 1,
            periodNumber: 1,
            periodSpan: 1,
            slotType: 'FREE',
            courseTitle: 'Free',
            room: '-',
            facultyIds: ['00000000-0000-0000-0000-000000000001'],
          },
        ],
        cfg
      )
    ).toThrow(/FREE slots cannot have faculty/);

    expect(() =>
      validateDraftSlotsAgainstConfig(
        [
          {
            dayOrder: 2,
            periodNumber: 2,
            periodSpan: 2,
            slotType: 'PRACTICAL',
            courseTitle: 'Lab',
            room: 'L1',
            facultyIds: [],
          },
          {
            dayOrder: 2,
            periodNumber: 3,
            periodSpan: 1,
            slotType: 'THEORY',
            courseTitle: 'Theory',
            room: 'R1',
            facultyIds: [],
          },
        ],
        cfg
      )
    ).toThrow(/Intra-class period overlap/);
  });

  it('detects cross-class faculty overlap across multi-period spans on same dayOrder', () => {
    const facId = '00000000-0000-0000-0000-000000000010';
    const published = [
      {
        classId: 'cls-1',
        classCode: 'CS-A',
        dayOrder: 1,
        periodNumber: 2,
        periodSpan: 2,
        facultyId: facId,
        facultyInitials: 'AR',
      },
    ];

    expect(() =>
      detectFacultyConflicts(
        [
          {
            dayOrder: 1,
            periodNumber: 3,
            periodSpan: 2,
            slotType: 'THEORY',
            courseTitle: 'Systems',
            room: 'R2',
            facultyIds: [facId],
          },
        ],
        published
      )
    ).toThrow(/Faculty timetable conflict detected/);

    // Non-overlapping period (P4) or different dayOrder passes cleanly
    expect(() =>
      detectFacultyConflicts(
        [
          {
            dayOrder: 1,
            periodNumber: 4,
            periodSpan: 1,
            slotType: 'THEORY',
            courseTitle: 'Systems',
            room: 'R2',
            facultyIds: [facId],
          },
        ],
        published
      )
    ).not.toThrow();
  });

  it('validates 6x6 merged slots P1-P3 and P4-P6 and reports all out-of-bounds P7 slots with exact day/period', () => {
    const cfg = { dayOrderCycleLength: 6, periodsPerDay: 6 };

    expect(() =>
      validateDraftSlotsAgainstConfig(
        [
          {
            dayOrder: 1,
            periodNumber: 1,
            periodSpan: 3,
            slotType: 'PROJECT',
            courseTitle: 'Major Project',
            room: 'AI-301',
            facultyIds: [],
          },
          {
            dayOrder: 1,
            periodNumber: 4,
            periodSpan: 3,
            slotType: 'PROJECT',
            courseTitle: 'Major Project',
            room: 'AI-301',
            facultyIds: [],
          },
        ],
        cfg
      )
    ).not.toThrow();

    try {
      validateDraftSlotsAgainstConfig(
        [
          {
            dayOrder: 2,
            periodNumber: 7,
            periodSpan: 1,
            slotType: 'LIBRARY',
            courseTitle: 'Library Hour',
            room: 'Central Library',
            facultyIds: [],
          },
          {
            dayOrder: 3,
            periodNumber: 7,
            periodSpan: 1,
            slotType: 'PROJECT',
            courseTitle: 'Major Project',
            room: 'AI-301',
            facultyIds: [],
          },
        ],
        cfg
      );
      throw new Error('Expected ValidationError');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      const vErr = err as ValidationError;
      expect(vErr.details).toHaveLength(2);
      expect(vErr.details?.[0]?.field).toBe('dayOrder:2,period:7');
      expect(vErr.details?.[0]?.message).toContain('Day 2, P7');
      expect(vErr.details?.[0]?.message).toContain('Library Hour');
      expect(vErr.details?.[1]?.field).toBe('dayOrder:3,period:7');
      expect(vErr.details?.[1]?.message).toContain('Day 3, P7');
    }
  });
});
