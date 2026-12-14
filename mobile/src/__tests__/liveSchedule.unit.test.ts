import { getIstNowParts, getMsUntilNextIstMinute } from '../features/shared/istClock';
import { pickNextClassSlot } from '../features/student/home/useStudentHomeData';
import {
  detectCurrentIstPeriodNumber,
  resolveLiveScheduleState,
} from '../features/timetable/liveSchedule';
import type { TimetableConfig, TimetableSlotItem } from '../repositories/types';

const CUSTOM_CONFIG: TimetableConfig = {
  dayOrderCycleLength: 5,
  periods: [
    { periodNumber: 1, startTime: '08:30', endTime: '09:20' },
    { periodNumber: 2, startTime: '09:20', endTime: '10:10' },
    { periodNumber: 3, startTime: '10:25', endTime: '11:15' },
    { periodNumber: 4, startTime: '12:00', endTime: '12:50' },
  ],
  breaks: [
    { afterPeriod: 2, label: 'Tea Break', durationLabel: '15 min', startTime: '10:10', endTime: '10:25' },
    { afterPeriod: 3, label: 'Lunch Break', durationLabel: '45 min', startTime: '11:15', endTime: '12:00' },
  ],
};

const SLOTS: readonly TimetableSlotItem[] = [
  { id: 's1', dayOrder: 2, periodNumber: 1, startTime: '08:30', endTime: '09:20', courseTitle: 'Algorithms', room: 'R1', instructorName: 'Dr. Rao', slotType: 'theory' },
  { id: 's2', dayOrder: 2, periodNumber: 2, startTime: '09:20', endTime: '10:10', courseTitle: 'Free Hour', room: '—', slotType: 'free' },
  { id: 's3', dayOrder: 2, periodNumber: 3, startTime: '10:25', endTime: '11:15', courseTitle: 'OS Lab', room: 'L1', substitute: true, substituteFacultyName: 'Dr. Meera Sen', slotType: 'practical' },
  { id: 's4', dayOrder: 2, periodNumber: 4, startTime: '12:00', endTime: '12:50', courseTitle: 'Networks', room: 'R4', instructorName: 'Prof. Iyer', slotType: 'theory' },
];

describe('Phase 2B IST Clock & Live Schedule Pure Logic', () => {
  it('converts instants consistently to Asia/Kolkata regardless of host offset format', () => {
    const utcMorning = new Date('2026-12-14T03:00:00Z'); // 08:30:00 IST
    const nyEquivalent = new Date('2026-12-13T22:00:00-05:00'); // exact same instant = 08:30:00 IST
    const tokyoEquivalent = new Date('2026-12-14T12:00:00+09:00'); // exact same instant = 08:30:00 IST

    expect(getIstNowParts(utcMorning)).toMatchObject({ dateStr: '2026-12-14', hour: 8, minute: 30 });
    expect(getIstNowParts(nyEquivalent)).toEqual(getIstNowParts(utcMorning));
    expect(getIstNowParts(tokyoEquivalent)).toEqual(getIstNowParts(utcMorning));
    expect(getMsUntilNextIstMinute(new Date('2026-12-14T08:30:45.250+05:30'))).toBe(14_750);
  });

  it('handles exact period start/end boundaries, breaks, free periods, substitutes, and after-hours', () => {
    const dayCtx = { dateIso: '2026-12-14', dayOrder: 2, isHoliday: false, isWorkingDay: true };

    // Before first period (08:29:59 IST) -> UPCOMING P1
    const before = resolveLiveScheduleState({ slots: SLOTS, config: CUSTOM_CONFIG, now: new Date('2026-12-14T08:29:59+05:30'), calendarDay: dayCtx });
    expect(before.status).toBe('UPCOMING');
    expect(before.badgeLabel).toBe('UPCOMING · P1');
    expect(before.nextSlot?.id).toBe('s1');
    expect(detectCurrentIstPeriodNumber(SLOTS, new Date('2026-12-14T08:29:59+05:30'), CUSTOM_CONFIG)).toBeNull();

    // Exact start (08:30:00 IST) -> LIVE P1
    const p1Start = resolveLiveScheduleState({ slots: SLOTS, config: CUSTOM_CONFIG, now: new Date('2026-12-14T08:30:00+05:30'), calendarDay: dayCtx });
    expect(p1Start.status).toBe('LIVE');
    expect(p1Start.currentSlot?.id).toBe('s1');
    expect(p1Start.slotStatesById.s1).toBe('LIVE');

    // Exact end of P1 / start of P2 Free Period (09:20:00 IST)
    const p2Start = resolveLiveScheduleState({ slots: SLOTS, config: CUSTOM_CONFIG, now: new Date('2026-12-14T09:20:00+05:30'), calendarDay: dayCtx });
    expect(p2Start.status).toBe('FREE_PERIOD');
    expect(p2Start.slotStatesById.s1).toBe('COMPLETED');
    expect(p2Start.slotStatesById.s2).toBe('FREE_PERIOD');
    expect(p2Start.nextSlot?.id).toBe('s3');

    // Tea Break (10:10:00 IST) & Lunch Break (11:30:00 IST)
    const teaBreak = resolveLiveScheduleState({ slots: SLOTS, config: CUSTOM_CONFIG, now: new Date('2026-12-14T10:10:00+05:30'), calendarDay: dayCtx });
    expect(teaBreak.status).toBe('BREAK');
    expect(teaBreak.activeBreak?.label).toBe('Tea Break');
    expect(teaBreak.nextSlot?.id).toBe('s3');

    const lunchBreak = resolveLiveScheduleState({ slots: SLOTS, config: CUSTOM_CONFIG, now: new Date('2026-12-14T11:30:00+05:30'), calendarDay: dayCtx });
    expect(lunchBreak.status).toBe('BREAK');
    expect(lunchBreak.activeBreak?.label).toBe('Lunch Break');
    expect(lunchBreak.nextSlot?.id).toBe('s4');

    // Substitute active period (10:30:00 IST)
    const subLive = resolveLiveScheduleState({ slots: SLOTS, config: CUSTOM_CONFIG, now: new Date('2026-12-14T10:30:00+05:30'), calendarDay: dayCtx });
    expect(subLive.status).toBe('LIVE');
    expect(subLive.currentSlot?.substitute).toBe(true);
    expect(subLive.currentSlot?.substituteFacultyName).toBe('Dr. Meera Sen');

    // Exact end of final period (12:50:00 IST) -> COMPLETED / NO LIVE CLASS
    const afterFinal = resolveLiveScheduleState({ slots: SLOTS, config: CUSTOM_CONFIG, now: new Date('2026-12-14T12:50:00+05:30'), calendarDay: dayCtx });
    expect(afterFinal.status).toBe('COMPLETED');
    expect(afterFinal.badgeLabel).toBe('NO LIVE CLASS');
    expect(afterFinal.currentSlot).toBeNull();
    expect(afterFinal.nextSlot).toBeNull();
    expect(pickNextClassSlot(SLOTS, new Date('2026-12-14T12:50:00+05:30'), CUSTOM_CONFIG, dayCtx)).toBeNull();
  });

  it('handles holidays, non-working days, stale academic dates, and empty timetable config safely', () => {
    const holiday = resolveLiveScheduleState({
      slots: SLOTS,
      config: CUSTOM_CONFIG,
      now: new Date('2026-12-14T09:00:00+05:30'),
      calendarDay: { dateIso: '2026-12-14', dayOrder: 0, isHoliday: true, holidayReason: 'Pongal', isWorkingDay: false },
    });
    expect(holiday.status).toBe('HOLIDAY');
    expect(holiday.subtitle).toContain('Pongal');
    expect(holiday.currentSlot).toBeNull();

    const stale = resolveLiveScheduleState({
      slots: SLOTS,
      config: CUSTOM_CONFIG,
      now: new Date('2026-12-15T09:00:00+05:30'),
      calendarDay: { dateIso: '2026-12-14', dayOrder: 2, isHoliday: false, isWorkingDay: true },
    });
    expect(stale.isStaleDate).toBe(true);
    expect(stale.status).toBe('NO_CLASSES');

    const empty = resolveLiveScheduleState({
      slots: [],
      config: { dayOrderCycleLength: 5, periods: [], breaks: [] },
      now: new Date('2026-12-14T09:00:00+05:30'),
      calendarDay: { dateIso: '2026-12-14', dayOrder: 1, isWorkingDay: true },
    });
    expect(empty.status).toBe('NO_CLASSES');
    expect(empty.headline).toBe('No Live Class');
  });
});
