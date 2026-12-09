import { type PrismaClient, TimetableStatus } from '@prisma/client';

import type { SlotTypeValue } from '../src/modules/timetables/timetables.types';

export interface IiMcaSampleSlotBlueprint {
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly slotType: SlotTypeValue;
  readonly courseTitle: string;
  readonly room: string;
  readonly facultyInitials: readonly string[];
}

/** Dev-only / unit-test II MCA 7-period, 6-day timetable config & break (never seeded to production). */
export const II_MCA_DEV_CONFIG = {
  dayOrderCycleLength: 6,
  periodsPerDay: 7,
  periods: [
    { periodNumber: 1, startTime: '09:00', endTime: '09:50' },
    { periodNumber: 2, startTime: '09:50', endTime: '10:40' },
    { periodNumber: 3, startTime: '10:40', endTime: '11:30' },
    { periodNumber: 4, startTime: '11:50', endTime: '12:40' },
    { periodNumber: 5, startTime: '12:40', endTime: '13:30' },
    { periodNumber: 6, startTime: '13:30', endTime: '14:20' },
    { periodNumber: 7, startTime: '14:20', endTime: '15:15' },
  ],
  breaks: [
    {
      afterPeriod: 3,
      label: 'Break',
      durationLabel: '20 min',
      startTime: '11:30',
      endTime: '11:50',
    },
  ],
} as const;

const s = (
  dayOrder: number,
  periodNumber: number,
  periodSpan: number,
  slotType: SlotTypeValue,
  courseTitle: string,
  facultyInitials: readonly string[],
  room = 'Project Lab'
): IiMcaSampleSlotBlueprint => ({
  dayOrder,
  periodNumber,
  periodSpan,
  slotType,
  courseTitle,
  room,
  facultyInitials,
});

/** Exact II MCA 6-day sample schedule for dev seeding and unit tests (empty P7 cells allowed). */
export const II_MCA_DEV_SLOTS: readonly IiMcaSampleSlotBlueprint[] = [
  // Day I: Major Project (VL) P1-P3; Major Project (KS) P4-P6; P7 empty
  s(1, 1, 3, 'PROJECT', 'Major Project', ['VL']),
  s(1, 4, 3, 'PROJECT', 'Major Project', ['KS']),
  // Day II: Major Project (VL) P1-P3; P4 VL; P5 PR; P6 VL; P7 Library
  s(2, 1, 3, 'PROJECT', 'Major Project', ['VL']),
  s(2, 4, 1, 'PROJECT', 'Major Project', ['VL']),
  s(2, 5, 1, 'PROJECT', 'Major Project', ['PR']),
  s(2, 6, 1, 'PROJECT', 'Major Project', ['VL']),
  s(2, 7, 1, 'LIBRARY', 'Library', [], 'Central Library'),
  // Day III: Major Project (JK) P1-P3; Major Project (PR) P4-P5; P6 KS; P7 Major Project (PR)
  s(3, 1, 3, 'PROJECT', 'Major Project', ['JK']),
  s(3, 4, 2, 'PROJECT', 'Major Project', ['PR']),
  s(3, 6, 1, 'PROJECT', 'Major Project', ['KS']),
  s(3, 7, 1, 'PROJECT', 'Major Project', ['PR']),
  // Day IV: Major Project (JK) P1-P3; Major Project (KS) P4-P6; P7 empty
  s(4, 1, 3, 'PROJECT', 'Major Project', ['JK']),
  s(4, 4, 3, 'PROJECT', 'Major Project', ['KS']),
  // Day V: Major Project (VL) P1-P3; Major Project (JK) P4-P5; P6 KS; P7 empty
  s(5, 1, 3, 'PROJECT', 'Major Project', ['VL']),
  s(5, 4, 2, 'PROJECT', 'Major Project', ['JK']),
  s(5, 6, 1, 'PROJECT', 'Major Project', ['KS']),
  // Day VI: Major Project (VL) P1-P3; P4 KS; P5 VAP-II Python Practical (PR, practical); P6 KS; P7 empty
  s(6, 1, 3, 'PROJECT', 'Major Project', ['VL']),
  s(6, 4, 1, 'PROJECT', 'Major Project', ['KS']),
  s(6, 5, 1, 'PRACTICAL', 'VAP-II Python Practical', ['PR'], 'Python Lab'),
  s(6, 6, 1, 'PROJECT', 'Major Project', ['KS']),
];

/** Idempotently seeds the dev-only II MCA class + 7-period timetable (never for production). */
export async function ensureDevIiMcaTimetable(
  prisma: PrismaClient,
  opts: { readonly departmentId: string; readonly hodUserId: string }
): Promise<string> {
  const cls = await prisma.classSection.upsert({
    where: { departmentId_code: { departmentId: opts.departmentId, code: 'II-MCA' } },
    update: { name: 'II MCA', academicBatch: '2025-2027', semester: 4, isActive: true },
    create: {
      departmentId: opts.departmentId,
      code: 'II-MCA',
      name: 'II MCA',
      academicBatch: '2025-2027',
      semester: 4,
    },
  });
  await prisma.timetableConfig.upsert({
    where: { classId: cls.id },
    update: {
      dayOrderCycleLength: II_MCA_DEV_CONFIG.dayOrderCycleLength,
      periodsPerDay: II_MCA_DEV_CONFIG.periodsPerDay,
      periodsJson: [...II_MCA_DEV_CONFIG.periods],
      breaksJson: [...II_MCA_DEV_CONFIG.breaks],
    },
    create: {
      classId: cls.id,
      dayOrderCycleLength: II_MCA_DEV_CONFIG.dayOrderCycleLength,
      periodsPerDay: II_MCA_DEV_CONFIG.periodsPerDay,
      periodsJson: [...II_MCA_DEV_CONFIG.periods],
      breaksJson: [...II_MCA_DEV_CONFIG.breaks],
    },
  });

  const existing = await prisma.timetable.findFirst({
    where: { classId: cls.id, academicTerm: 'DEV-II-MCA', status: TimetableStatus.PUBLISHED },
  });
  if (!existing) {
    await prisma.timetable.create({
      data: {
        classId: cls.id,
        academicTerm: 'DEV-II-MCA',
        version: 1,
        status: TimetableStatus.PUBLISHED,
        createdByUserId: opts.hodUserId,
        publishedByUserId: opts.hodUserId,
        publishedAt: new Date(),
        slots: {
          create: II_MCA_DEV_SLOTS.map((slot) => ({
            dayOrder: slot.dayOrder,
            periodNumber: slot.periodNumber,
            periodSpan: slot.periodSpan,
            slotType: slot.slotType,
            courseCode: '',
            courseTitle: `${slot.courseTitle}${slot.facultyInitials.length > 0 ? ` (${slot.facultyInitials.join(', ')})` : ''}`,
            room: slot.room,
          })),
        },
      },
    });
  }
  return cls.id;
}
