import { II_MCA_DEV_CONFIG, II_MCA_DEV_SLOTS } from '../../prisma/iiMcaDevFixture';
import { seedDevSampleData } from '../../prisma/seedDev';
import { validateDraftSlotsAgainstConfig } from '../../src/modules/timetables/conflictDetector';
import {
  saveDraftSchema,
  slotInputSchema,
  upsertTimetableConfigSchema,
} from '../../src/modules/timetables/timetables.schema';

describe('II MCA 7-Period Timetable, Validation Messages & Course Code Removal', () => {
  it('validates the II MCA 7-period 6-day fixture with empty Period 7 cells and P7 = 55 min', () => {
    const cfg = upsertTimetableConfigSchema.parse(II_MCA_DEV_CONFIG);
    expect(cfg.periodsPerDay).toBe(7);
    expect(cfg.dayOrderCycleLength).toBe(6);
    expect(cfg.periods[6]).toEqual({ periodNumber: 7, startTime: '14:20', endTime: '15:15' });
    expect(cfg.breaks[0]).toMatchObject({ afterPeriod: 3, startTime: '11:30', endTime: '11:50' });

    const draftInput = saveDraftSchema.parse({
      academicTerm: '2026-EVEN',
      slots: II_MCA_DEV_SLOTS.map((slot) => ({
        dayOrder: slot.dayOrder,
        periodNumber: slot.periodNumber,
        periodSpan: slot.periodSpan,
        slotType: slot.slotType,
        courseTitle: slot.courseTitle,
        room: slot.room,
        facultyIds: [],
      })),
    });
    expect(() => validateDraftSlotsAgainstConfig(draftInput.slots, cfg)).not.toThrow();
    expect(draftInput.slots.filter((s) => s.dayOrder === 1 && s.periodNumber === 7)).toHaveLength(
      0
    );
  });

  it('reports exact period numbers in config validation errors and ignores optional courseCode', () => {
    const badEnd = upsertTimetableConfigSchema.safeParse({
      dayOrderCycleLength: 6,
      periodsPerDay: 4,
      periods: [
        { periodNumber: 1, startTime: '09:00', endTime: '09:50' },
        { periodNumber: 2, startTime: '09:50', endTime: '10:40' },
        { periodNumber: 3, startTime: '10:40', endTime: '11:30' },
        { periodNumber: 4, startTime: '12:40', endTime: '11:50' },
      ],
      breaks: [],
    });
    expect(badEnd.success).toBe(false);
    if (!badEnd.success) {
      expect(badEnd.error.issues.map((i) => i.message)).toContain(
        'Period 4: start must be before end'
      );
    }

    const overlap = upsertTimetableConfigSchema.safeParse({
      dayOrderCycleLength: 6,
      periodsPerDay: 2,
      periods: [
        { periodNumber: 1, startTime: '09:00', endTime: '10:00' },
        { periodNumber: 2, startTime: '09:45', endTime: '10:40' },
      ],
      breaks: [],
    });
    expect(overlap.success).toBe(false);
    if (!overlap.success) {
      expect(overlap.error.issues.map((i) => i.message)).toContain('Period 2: overlaps Period 1');
    }

    const parsedSlot = slotInputSchema.parse({
      dayOrder: 1,
      periodNumber: 1,
      periodSpan: 3,
      slotType: 'PROJECT',
      courseTitle: 'Major Project',
      room: 'Project Lab',
      facultyIds: [],
    });
    expect(parsedSlot.courseTitle).toBe('Major Project');
  });

  it('refuses to run dev fixture seeding in production environment', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await expect(seedDevSampleData({} as never, 'DevPass!12345')).rejects.toThrow(
        /Refusing to run npm run seed:dev/
      );
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
