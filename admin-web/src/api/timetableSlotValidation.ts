import type { ApiErrorDetail } from "./apiClient";
import type { TimetableConfigDto, TimetableSlotDto } from "./types";

export interface OutOfBoundsSlotIssue {
  readonly slot: TimetableSlotDto;
  readonly endPeriod: number;
  readonly canTrimToFit: boolean;
  readonly reason: string;
}

export function periodsOverlap(
  aStart: number,
  aSpan: number,
  bStart: number,
  bSpan: number,
): boolean {
  return aStart <= bStart + bSpan - 1 && bStart <= aStart + aSpan - 1;
}

export function isSlotWithinConfig(
  slot: Pick<TimetableSlotDto, "dayOrder" | "periodNumber" | "periodSpan">,
  config: Pick<TimetableConfigDto, "dayOrderCycleLength" | "periodsPerDay">,
): boolean {
  const span = Math.max(1, slot.periodSpan);
  const endPeriod = slot.periodNumber + span - 1;
  return (
    slot.dayOrder >= 1 &&
    slot.dayOrder <= config.dayOrderCycleLength &&
    slot.periodNumber >= 1 &&
    slot.periodSpan >= 1 &&
    endPeriod <= config.periodsPerDay
  );
}

export function describeOutOfBoundsReason(
  slot: Pick<
    TimetableSlotDto,
    "dayOrder" | "periodNumber" | "periodSpan" | "courseTitle"
  >,
  config: Pick<TimetableConfigDto, "dayOrderCycleLength" | "periodsPerDay">,
): string {
  const endPeriod = slot.periodNumber + Math.max(1, slot.periodSpan) - 1;
  const reasons: string[] = [];
  if (slot.dayOrder < 1 || slot.dayOrder > config.dayOrderCycleLength) {
    reasons.push(
      `Day ${slot.dayOrder} exceeds configured cycle length (${config.dayOrderCycleLength})`,
    );
  }
  if (slot.periodNumber < 1 || slot.periodNumber > config.periodsPerDay) {
    reasons.push(
      `Starts at P${slot.periodNumber}, exceeds configured ${config.periodsPerDay} periods/day`,
    );
  } else if (endPeriod > config.periodsPerDay) {
    reasons.push(
      `Spans P${slot.periodNumber}-P${endPeriod} (span ${slot.periodSpan}), exceeds configured ${config.periodsPerDay} periods/day`,
    );
  }
  return reasons.join("; ");
}

export function splitSlotsByConfig(
  slots: readonly TimetableSlotDto[],
  config: Pick<TimetableConfigDto, "dayOrderCycleLength" | "periodsPerDay">,
): {
  readonly validSlots: readonly TimetableSlotDto[];
  readonly invalidSlots: readonly OutOfBoundsSlotIssue[];
} {
  const validSlots: TimetableSlotDto[] = [];
  const invalidSlots: OutOfBoundsSlotIssue[] = [];

  for (const slot of slots) {
    if (isSlotWithinConfig(slot, config)) {
      validSlots.push(slot);
    } else {
      const endPeriod = slot.periodNumber + Math.max(1, slot.periodSpan) - 1;
      const canTrimToFit =
        slot.dayOrder >= 1 &&
        slot.dayOrder <= config.dayOrderCycleLength &&
        slot.periodNumber >= 1 &&
        slot.periodNumber <= config.periodsPerDay &&
        endPeriod > config.periodsPerDay;
      invalidSlots.push({
        slot,
        endPeriod,
        canTrimToFit,
        reason: describeOutOfBoundsReason(slot, config),
      });
    }
  }

  return { validSlots, invalidSlots };
}

export function toOutOfBoundsErrorState(
  issues: readonly OutOfBoundsSlotIssue[],
  config: Pick<TimetableConfigDto, "dayOrderCycleLength" | "periodsPerDay">,
): {
  readonly message: string;
  readonly details: readonly ApiErrorDetail[];
} {
  const details: ApiErrorDetail[] = issues.map((item) => {
    const { slot, endPeriod } = item;
    const label =
      slot.periodSpan > 1
        ? `P${slot.periodNumber}-P${endPeriod}`
        : `P${slot.periodNumber}`;
    return {
      field: `dayOrder:${slot.dayOrder},period:${slot.periodNumber}`,
      message: `Day ${slot.dayOrder}, ${label} ("${slot.courseTitle}"): ${item.reason}`,
    };
  });
  return {
    message: `Cannot save draft while ${issues.length} slot(s) exceed ${config.dayOrderCycleLength} day orders × ${config.periodsPerDay} periods. Edit, trim, or remove them below.`,
    details,
  };
}

export function validateSlotPlacement(
  candidate: Pick<
    TimetableSlotDto,
    "dayOrder" | "periodNumber" | "periodSpan" | "slotType" | "courseTitle" | "room" | "faculty"
  >,
  existingSlots: readonly TimetableSlotDto[],
  config: Pick<TimetableConfigDto, "dayOrderCycleLength" | "periodsPerDay">,
  ignoreCoord?: { readonly dayOrder: number; readonly periodNumber: number } | null,
): string | null {
  if (!candidate.courseTitle.trim() || !candidate.room.trim()) {
    return "Subject and room are required.";
  }
  if (candidate.dayOrder < 1 || candidate.dayOrder > config.dayOrderCycleLength) {
    return `Day Order ${candidate.dayOrder} exceeds configured cycle length (${config.dayOrderCycleLength}).`;
  }
  if (candidate.periodNumber < 1 || candidate.periodNumber > config.periodsPerDay) {
    return `Day ${candidate.dayOrder}, period ${candidate.periodNumber} exceeds configured periodsPerDay (${config.periodsPerDay}).`;
  }
  if (!Number.isFinite(candidate.periodSpan) || candidate.periodSpan < 1 || candidate.periodSpan > 6) {
    return "Period span must be between 1 and 6.";
  }
  const endPeriod = candidate.periodNumber + candidate.periodSpan - 1;
  if (endPeriod > config.periodsPerDay) {
    const maxSpan = config.periodsPerDay - candidate.periodNumber + 1;
    return `Day ${candidate.dayOrder}, P${candidate.periodNumber} with span ${candidate.periodSpan} (through P${endPeriod}) exceeds periodsPerDay (${config.periodsPerDay}). Max span from P${candidate.periodNumber} is ${maxSpan}.`;
  }
  if (candidate.slotType === "FREE" && candidate.faculty.length > 0) {
    return "FREE slots cannot have faculty assigned.";
  }

  const overlaps = existingSlots.find((other) => {
    if (
      ignoreCoord &&
      other.dayOrder === ignoreCoord.dayOrder &&
      other.periodNumber === ignoreCoord.periodNumber
    ) {
      return false;
    }
    return (
      other.dayOrder === candidate.dayOrder &&
      periodsOverlap(
        candidate.periodNumber,
        candidate.periodSpan,
        other.periodNumber,
        other.periodSpan,
      )
    );
  });

  if (overlaps) {
    const oEnd = overlaps.periodNumber + overlaps.periodSpan - 1;
    const oLabel =
      overlaps.periodSpan > 1
        ? `P${overlaps.periodNumber}-P${oEnd}`
        : `P${overlaps.periodNumber}`;
    return `Day ${candidate.dayOrder}, P${candidate.periodNumber}${candidate.periodSpan > 1 ? `-P${endPeriod}` : ""} overlaps ${oLabel} ("${overlaps.courseTitle}").`;
  }

  return null;
}

export function validateCopyDayRow(
  slots: readonly TimetableSlotDto[],
  sourceDayOrder: number,
  targetDayOrder: number,
  config: Pick<TimetableConfigDto, "dayOrderCycleLength" | "periodsPerDay">,
): { readonly ok: true } | { readonly ok: false; readonly message: string; readonly details: readonly ApiErrorDetail[] } {
  if (
    sourceDayOrder < 1 ||
    sourceDayOrder > config.dayOrderCycleLength ||
    targetDayOrder < 1 ||
    targetDayOrder > config.dayOrderCycleLength
  ) {
    return {
      ok: false,
      message: `Cannot copy Day ${sourceDayOrder} to Day ${targetDayOrder}: day order exceeds cycle length (${config.dayOrderCycleLength}).`,
      details: [],
    };
  }

  const sourceSlots = slots.filter((s) => s.dayOrder === sourceDayOrder);
  const { invalidSlots } = splitSlotsByConfig(sourceSlots, config);
  if (invalidSlots.length > 0) {
    return {
      ok: false,
      message: `Cannot copy Day ${sourceDayOrder} to Day ${targetDayOrder} while Day ${sourceDayOrder} contains ${invalidSlots.length} out-of-bounds slot(s). Resolve or remove them first.`,
      details: invalidSlots.map((item) => ({
        field: `dayOrder:${item.slot.dayOrder},period:${item.slot.periodNumber}`,
        message: `Day ${item.slot.dayOrder}, P${item.slot.periodNumber} ("${item.slot.courseTitle}"): ${item.reason}`,
      })),
    };
  }

  return { ok: true };
}
