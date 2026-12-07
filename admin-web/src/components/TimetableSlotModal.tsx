import { useState } from "react";

import type {
  ProvisionedUserDto,
  SlotTypeValue,
  TimetableConfigDto,
  TimetableSlotDto,
} from "../api/types";
import { Banner } from "./Feedback";

const SLOT_TYPES: readonly SlotTypeValue[] = [
  "THEORY",
  "PRACTICAL",
  "PROJECT",
  "LIBRARY",
  "FREE",
];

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

  function toggleFaculty(facultyId: string) {
    setSelectedFacultyIds((prev) => {
      if (prev.includes(facultyId)) {
        return prev.filter((id) => id !== facultyId);
      }
      if (prev.length >= 6) return prev;
      return [...prev, facultyId];
    });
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

    const facultyMembers = selectedFacultyIds.map((fid) => {
      const u = facultyUsers.find((user) => user.faculty?.id === fid);
      return {
        facultyId: fid,
        initials: u?.faculty?.initials ?? "FAC",
        fullName: u?.fullName ?? "Faculty",
      };
    });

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
      faculty: facultyMembers,
    });
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        zIndex: 60,
      }}
      data-testid="timetable-slot-modal"
    >
      <form
        onSubmit={handleSubmit}
        className="hc-card"
        style={{
          maxWidth: 540,
          width: "100%",
          maxHeight: "90vh",
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 17 }}>
              {editingSlot ? "Edit Slot" : "Add Slot"} — Day {dayOrder}, P
              {periodNumber}
            </h3>
            <div style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}>
              Covering P{periodNumber}
              {effectiveSpan > 1
                ? `-P${periodNumber + effectiveSpan - 1}`
                : ""}{" "}
              (max span {maxSpan})
            </div>
          </div>
          <button
            type="button"
            className="hc-btn hc-btn-ghost"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        {localError ? (
          <Banner
            tone="danger"
            title="Invalid Slot"
            message={localError}
            testId="slot-modal-error"
          />
        ) : null}

        <div className="hc-grid-2">
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Slot Type</span>
            <select
              className="hc-select"
              data-testid="slot-type-select"
              value={slotType}
              onChange={(e) =>
                handleSlotTypeChange(e.target.value as SlotTypeValue)
              }
            >
              {SLOT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>
              Period Span (1-{maxSpan})
            </span>
            <input
              type="number"
              min={1}
              max={maxSpan}
              className="hc-input"
              data-testid="slot-span-input"
              value={periodSpanText}
              onChange={(e) => setPeriodSpanText(e.target.value)}
              required
            />
          </label>
        </div>

        <div className="hc-grid-2">
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Course Code</span>
            <input
              className="hc-input"
              data-testid="slot-course-code"
              placeholder="CS201"
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              required
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Room / Lab</span>
            <input
              className="hc-input"
              data-testid="slot-room"
              placeholder="C-204"
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              required
            />
          </label>
        </div>

        <div className="hc-grid-2">
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Course Title</span>
            <input
              className="hc-input"
              data-testid="slot-course-title"
              placeholder="Operating Systems"
              value={courseTitle}
              onChange={(e) => setCourseTitle(e.target.value)}
              required
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>
              Batch / Section (Optional)
            </span>
            <input
              className="hc-input"
              data-testid="slot-batch"
              placeholder="Batch B1"
              value={batchOrSection}
              onChange={(e) => setBatchOrSection(e.target.value)}
            />
          </label>
        </div>

        <div>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
            Assign Faculty (Multi-select up to 6)
          </div>
          {slotType === "FREE" ? (
            <div style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}>
              FREE periods do not accept faculty assignments.
            </div>
          ) : facultyUsers.length === 0 ? (
            <div style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}>
              No faculty accounts found in scope.
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                gap: 8,
                maxHeight: 170,
                overflowY: "auto",
                padding: 8,
                border: "1px solid var(--hc-border)",
                borderRadius: 10,
              }}
            >
              {facultyUsers.map((u) => {
                const fac = u.faculty!;
                const checked = selectedFacultyIds.includes(fac.id);
                return (
                  <label
                    key={fac.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      fontSize: 13,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      data-testid={`slot-faculty-${fac.id}`}
                      checked={checked}
                      onChange={() => toggleFaculty(fac.id)}
                    />
                    <span>
                      <strong>{fac.initials}</strong> · {u.fullName}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            marginTop: 4,
          }}
        >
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
          <div style={{ display: "flex", gap: 8 }}>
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
    </div>
  );
}
