import { useState } from "react";

import { formatTimeRange12h } from "../api/timeFormat";
import { validateSlotPlacement } from "../api/timetableSlotValidation";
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
  const [dayOrder, setDayOrder] = useState(
    editingSlot?.dayOrder ?? initialDayOrder,
  );
  const [periodNumber, setPeriodNumber] = useState(
    editingSlot?.periodNumber ?? initialPeriodNumber,
  );
  const [slotType, setSlotType] = useState<SlotTypeValue>(
    editingSlot?.slotType ?? "THEORY",
  );
  const [periodSpanText, setPeriodSpanText] = useState(
    String(editingSlot?.periodSpan ?? 1),
  );
  const [courseTitle, setCourseTitle] = useState(
    editingSlot?.courseTitle ?? "",
  );
  const subjectSuggestions = Array.from(
    new Set(existingSlots.map((s) => s.courseTitle.trim()).filter(Boolean)),
  );
  const [room, setRoom] = useState(editingSlot?.room ?? "");
  const [batchOrSection, setBatchOrSection] = useState(
    editingSlot?.batchOrSection ?? "",
  );
  const [selectedFacultyIds, setSelectedFacultyIds] = useState<string[]>(
    editingSlot?.faculty.map((f) => f.facultyId) ?? [],
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const maxSpan = Math.max(
    0,
    Math.min(6, config.periodsPerDay - periodNumber + 1),
  );
  const parsedSpan = Number.parseInt(periodSpanText, 10);
  const effectiveSpan = Math.max(
    1,
    Math.min(Math.max(1, maxSpan), Number.isFinite(parsedSpan) ? parsedSpan : 1),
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
      if (!courseTitle.trim()) setCourseTitle("Free Period");
      if (!room.trim()) setRoom("-");
    } else if (next === "LIBRARY") {
      if (!courseTitle.trim()) setCourseTitle("Library Hour");
      if (!room.trim()) setRoom("Central Library");
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    const trimmedTitle = courseTitle.trim();
    const trimmedRoom = room.trim();
    const nextFaculty = selectedFacultyIds.map((fid) => {
      const u = facultyUsers.find((user) => user.faculty?.id === fid);
      return {
        facultyId: fid,
        initials: u?.faculty?.initials ?? "FAC",
        fullName: u?.fullName ?? "Faculty",
      };
    });

    const placementError = validateSlotPlacement(
      {
        dayOrder,
        periodNumber,
        periodSpan: Number.isFinite(parsedSpan) ? parsedSpan : 0,
        slotType,
        courseTitle: trimmedTitle,
        room: trimmedRoom,
        faculty: nextFaculty,
      },
      existingSlots,
      config,
      editingSlot
        ? {
            dayOrder: editingSlot.dayOrder,
            periodNumber: editingSlot.periodNumber,
          }
        : null,
    );
    if (placementError) {
      setLocalError(placementError);
      return;
    }

    onSave({
      ...(editingSlot?.id ? { id: editingSlot.id } : {}),
      dayOrder,
      periodNumber,
      periodSpan: parsedSpan,
      slotType,
      courseTitle: trimmedTitle,
      room: trimmedRoom,
      batchOrSection: batchOrSection.trim() || null,
      faculty: nextFaculty,
    });
  }

  return (
    <Modal
      title={`${editingSlot ? "Edit Slot" : "Add Slot"} — Day ${dayOrder}, P${periodNumber}`}
      subtitle={`Covering P${periodNumber}${effectiveSpan > 1 ? `-P${endPeriodNumber}` : ""}${windowLabel ? ` · ${windowLabel}` : ""} (${maxSpan >= 1 ? `max span ${maxSpan}` : `outside ${config.periodsPerDay}-period schedule`})`}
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
          showCoordinateSelectors={Boolean(editingSlot)}
          dayOrder={dayOrder}
          onDayOrderChange={(nextDay) => {
            setDayOrder(nextDay);
            setLocalError(null);
          }}
          dayOrderCycleLength={config.dayOrderCycleLength}
          periodsPerDay={config.periodsPerDay}
          onPeriodNumberChange={(nextPeriod) => {
            setPeriodNumber(nextPeriod);
            setLocalError(null);
          }}
          periodNumber={periodNumber}
          maxSpan={maxSpan}
          periodSpanText={periodSpanText}
          setPeriodSpanText={setPeriodSpanText}
          courseTitle={courseTitle}
          setCourseTitle={setCourseTitle}
          subjectSuggestions={subjectSuggestions}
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
