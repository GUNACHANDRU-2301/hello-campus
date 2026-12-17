import { ConflictError, ValidationError, type ErrorDetail } from '../../errors/AppError';
import type { SlotDraftInput } from './timetables.schema';
import type { TimetableConfigRecord } from './timetables.types';

export interface ExistingPublishedFacultySlot {
  readonly classId: string;
  readonly classCode: string;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly facultyId: string;
  readonly facultyInitials: string;
}

/** True when `[aStart, aStart + aSpan - 1]` overlaps `[bStart, bStart + bSpan - 1]`. */
export function periodsOverlap(
  aStart: number,
  aSpan: number,
  bStart: number,
  bSpan: number
): boolean {
  const aEnd = aStart + aSpan - 1;
  const bEnd = bStart + bSpan - 1;
  return aStart <= bEnd && bStart <= aEnd;
}

function collectSlotConfigErrors(
  slots: readonly SlotDraftInput[],
  config: Pick<TimetableConfigRecord, 'dayOrderCycleLength' | 'periodsPerDay'>
): readonly ErrorDetail[] {
  const details: ErrorDetail[] = [];

  for (const slot of slots) {
    const coord = `dayOrder:${slot.dayOrder},period:${slot.periodNumber}`;
    if (slot.dayOrder < 1 || slot.dayOrder > config.dayOrderCycleLength) {
      details.push({
        field: coord,
        message: `Day ${slot.dayOrder}, P${slot.periodNumber} ("${slot.courseTitle}"): slot dayOrder ${slot.dayOrder} exceeds class cycle length (${config.dayOrderCycleLength})`,
      });
      continue;
    }
    const endPeriod = slot.periodNumber + slot.periodSpan - 1;
    if (slot.periodNumber < 1 || slot.periodSpan < 1 || endPeriod > config.periodsPerDay) {
      const spanLabel = slot.periodSpan > 1 ? `P${slot.periodNumber}-P${endPeriod}` : `P${slot.periodNumber}`;
      details.push({
        field: coord,
        message: `Day ${slot.dayOrder}, ${spanLabel} ("${slot.courseTitle}"): slot starting at period ${slot.periodNumber} with span ${slot.periodSpan} exceeds periodsPerDay (${config.periodsPerDay})`,
      });
      continue;
    }
    if (slot.slotType === 'FREE' && slot.facultyIds.length > 0) {
      details.push({
        field: coord,
        message: `Day ${slot.dayOrder}, P${slot.periodNumber} ("${slot.courseTitle}"): FREE slots cannot have faculty assigned`,
      });
    }
  }

  return details;
}

/** Validates slot dayOrder, period bounds, and intra-class overlaps against class TimetableConfig. */
export function validateDraftSlotsAgainstConfig(
  slots: readonly SlotDraftInput[],
  config: Pick<TimetableConfigRecord, 'dayOrderCycleLength' | 'periodsPerDay'>
): void {
  const configErrors = collectSlotConfigErrors(slots, config);
  if (configErrors.length > 0) {
    const summary =
      configErrors.length === 1
        ? configErrors[0]!.message
        : `${configErrors.length} slots exceed active timetable config (${configErrors[0]!.message})`;
    throw new ValidationError(summary, configErrors);
  }

  const perDay: Map<number, SlotDraftInput[]> = new Map();
  const overlapDetails: ErrorDetail[] = [];

  for (const slot of slots) {
    const existingForDay = perDay.get(slot.dayOrder) ?? [];
    for (const prev of existingForDay) {
      if (periodsOverlap(prev.periodNumber, prev.periodSpan, slot.periodNumber, slot.periodSpan)) {
        overlapDetails.push({
          field: `dayOrder:${slot.dayOrder},period:${slot.periodNumber}`,
          message: `Intra-class period overlap on Day ${slot.dayOrder} around period ${slot.periodNumber} ("${slot.courseTitle}")`,
        });
      }
    }
    existingForDay.push(slot);
    perDay.set(slot.dayOrder, existingForDay);
  }

  if (overlapDetails.length > 0) {
    throw new ConflictError(overlapDetails[0]!.message, overlapDetails);
  }
}

/** Detects multi-period span faculty double-booking against published slots of other classes. */
export function detectFacultyConflicts(
  candidateSlots: readonly SlotDraftInput[],
  publishedOtherSlots: readonly ExistingPublishedFacultySlot[]
): void {
  const details: ErrorDetail[] = [];

  for (const slot of candidateSlots) {
    if (slot.facultyIds.length === 0) continue;
    const candidateFacultySet = new Set(slot.facultyIds);
    const slotEnd = slot.periodNumber + slot.periodSpan - 1;

    for (const other of publishedOtherSlots) {
      if (other.dayOrder !== slot.dayOrder) continue;
      if (!candidateFacultySet.has(other.facultyId)) continue;
      if (
        !periodsOverlap(slot.periodNumber, slot.periodSpan, other.periodNumber, other.periodSpan)
      ) {
        continue;
      }

      const otherEnd = other.periodNumber + other.periodSpan - 1;
      details.push({
        field: `dayOrder:${slot.dayOrder},period:${slot.periodNumber}`,
        message: `Faculty ${other.facultyInitials} conflict on Day ${slot.dayOrder} periods P${slot.periodNumber}-P${slotEnd} (already assigned to ${other.classCode} P${other.periodNumber}-P${otherEnd})`,
      });
    }
  }

  if (details.length > 0) {
    throw new ConflictError('Faculty timetable conflict detected', details);
  }
}
