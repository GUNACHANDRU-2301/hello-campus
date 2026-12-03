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
            courseCode: 'CS1',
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
            courseCode: 'FREE',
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
            courseCode: 'LAB',
            courseTitle: 'Lab',
            room: 'L1',
            facultyIds: [],
          },
          {
            dayOrder: 2,
            periodNumber: 3,
            periodSpan: 1,
            slotType: 'THEORY',
            courseCode: 'TH',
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
            courseCode: 'CS2',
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
            courseCode: 'CS2',
            courseTitle: 'Systems',
            room: 'R2',
            facultyIds: [facId],
          },
        ],
        published
      )
    ).not.toThrow();
  });
});
