import { useState } from "react";

import { formatTimeRange12h } from "../api/timeFormat";
import type {
  ProvisionedUserDto,
  SlotTypeValue,
  TimetableConfigDto,
  TimetableSlotDto,
} from "../api/types";
import { Banner } from "./Feedback";
import { Modal } from "./Modal";
import { TimetableFacultyPicker } from "./TimetableFacultyPicker";
import { TimetableSlotFields } from "./TimetableSlotFields";

function periodsOverlap(
  aStart: number,
  aSpan: number,
  bStart: number,
  bSpan: number,
): boolean {
  return aStart <= bStart + bSpan - 1 && bStart <= aStart + aSpan - 1;
}

export function TimetableSlotModal({
  config,
  existingSlots,
  editingSlot,
  facultyUsers,
  initialDayOrder,
  initialPeriodNumber,
  onSave,
  onDelete,
  onClose,
}: {
  readonly config: TimetableConfigDto;
  readonly existingSlots: readonly TimetableSlotDto[];
  readonly editingSlot: TimetableSlotDto | null;
  readonly facultyUsers: readonly ProvisionedUserDto[];
  readonly initialDayOrder: number;
  readonly initialPeriodNumber: number;
  readonly onSave: (slot: TimetableSlotDto) => void;
  readonly onDelete?: () => void;
  readonly onClose: () => void;
}) {
  const [slotType, setSlotType] = useState<SlotTypeValue>(
    editingSlot?.slotType ?? "THEORY",
  );
  const [periodSpanText, setPeriodSpanText] = useState(
    String(editingSlot?.periodSpan ?? 1),
  );
  const [courseCode, setCourseCode] = useState(editingSlot?.courseCode ?? "");
  const [courseTitle, setCourseTitle] = useState(
    editingSlot?.courseTitle ?? "",
  );
  const [room, setRoom] = useState(editingSlot?.room ?? "");
  const [batchOrSection, setBatchOrSection] = useState(
    editingSlot?.batchOrSection ?? "",
  );
  const [selectedFacultyIds, setSelectedFacultyIds] = useState<string[]>(
    editingSlot?.faculty.map((f) => f.facultyId) ?? [],
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const dayOrder = editingSlot?.dayOrder ?? initialDayOrder;
  const periodNumber = editingSlot?.periodNumber ?? initialPeriodNumber;
  const maxSpan = Math.min(6, config.periodsPerDay - periodNumber + 1);
  const parsedSpan = Number.parseInt(periodSpanText, 10);
  const effectiveSpan = Math.max(
    1,
    Math.min(maxSpan, Number.isFinite(parsedSpan) ? parsedSpan : 1),
  );
  const endPeriodNumber = periodNumber + effectiveSpan - 1;
  const startRule = config.periods.find((p) => p.periodNumber === periodNumber);
  const endRule = config.periods.find(
    (p) => p.periodNumber === endPeriodNumber,
  );
  const windowLabel =
    startRule && endRule
      ? formatTimeRange12h(startRule.startTime, endRule.endTime)
      : "";

  function handleSlotTypeChange(next: SlotTypeValue) {
    setSlotType(next);
    if (next === "FREE") {
      setSelectedFacultyIds([]);
      if (!courseCode.trim()) setCourseCode("FREE");
      if (!courseTitle.trim()) setCourseTitle("Free Period");
      if (!room.trim()) setRoom("-");
    } else if (next === "LIBRARY") {
      if (!courseCode.trim()) setCourseCode("LIB");
      if (!courseTitle.trim()) setCourseTitle("Library Hour");
      if (!room.trim()) setRoom("Central Library");
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!courseCode.trim() || !courseTitle.trim() || !room.trim()) {
      setLocalError("Course code, title, and room are required.");
      return;
    }
    if (slotType === "FREE" && selectedFacultyIds.length > 0) {
      setLocalError("FREE slots cannot have faculty assigned.");
      return;
    }
    const overlaps = existingSlots.some((other) => {
      if (
        editingSlot &&
        other.dayOrder === editingSlot.dayOrder &&
        other.periodNumber === editingSlot.periodNumber
      ) {
        return false;
      }
      return (
        other.dayOrder === dayOrder &&
        periodsOverlap(
          periodNumber,
          effectiveSpan,
          other.periodNumber,
          other.periodSpan,
        )
      );
    });
    if (overlaps) {
      setLocalError(
        `Periods P${periodNumber}-P${periodNumber + effectiveSpan - 1} overlap another slot on Day ${dayOrder}.`,
      );
      return;
    }

    onSave({
      ...(editingSlot?.id ? { id: editingSlot.id } : {}),
      dayOrder,
      periodNumber,
      periodSpan: effectiveSpan,
      slotType,
      courseCode: courseCode.trim().toUpperCase(),
      courseTitle: courseTitle.trim(),
      room: room.trim(),
      batchOrSection: batchOrSection.trim() || null,
      faculty: selectedFacultyIds.map((fid) => {
        const u = facultyUsers.find((user) => user.faculty?.id === fid);
        return {
          facultyId: fid,
          initials: u?.faculty?.initials ?? "FAC",
          fullName: u?.fullName ?? "Faculty",
        };
      }),
    });
  }

  return (
    <Modal
      title={`${editingSlot ? "Edit Slot" : "Add Slot"} — Day ${dayOrder}, P${periodNumber}`}
      subtitle={`Covering P${periodNumber}${effectiveSpan > 1 ? `-P${endPeriodNumber}` : ""}${windowLabel ? ` · ${windowLabel}` : ""} (max span ${maxSpan})`}
      testId="timetable-slot-modal"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="hc-form">
        {localError ? (
          <Banner
            tone="danger"
            title="Invalid Slot"
            message={localError}
            testId="slot-modal-error"
          />
        ) : null}

        <TimetableSlotFields
          slotType={slotType}
          onSlotTypeChange={handleSlotTypeChange}
          maxSpan={maxSpan}
          periodSpanText={periodSpanText}
          setPeriodSpanText={setPeriodSpanText}
          courseCode={courseCode}
          setCourseCode={setCourseCode}
          courseTitle={courseTitle}
          setCourseTitle={setCourseTitle}
          room={room}
          setRoom={setRoom}
          batchOrSection={batchOrSection}
          setBatchOrSection={setBatchOrSection}
        />

        <TimetableFacultyPicker
          slotType={slotType}
          facultyUsers={facultyUsers}
          selectedFacultyIds={selectedFacultyIds}
          onToggle={(fid) =>
            setSelectedFacultyIds((prev) =>
              prev.includes(fid)
                ? prev.filter((id) => id !== fid)
                : prev.length >= 6
                  ? prev
                  : [...prev, fid],
            )
          }
        />

        <div className="hc-page-head">
          {editingSlot && onDelete ? (
            <button
              type="button"
              className="hc-btn hc-btn-ghost"
              style={{ color: "var(--hc-danger-fg)" }}
              data-testid="slot-delete-btn"
              onClick={onDelete}
            >
              Remove Slot
            </button>
          ) : (
            <span />
          )}
          <div className="hc-row">
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="hc-btn hc-btn-primary"
              data-testid="slot-apply-btn"
            >
              {editingSlot ? "Update Slot" : "Add to Grid"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
