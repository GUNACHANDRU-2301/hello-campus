import { formatTimeRange12h } from "../api/timeFormat";
import type {
  CalendarDayDto,
  ClassSectionDto,
  ProvisionedUserDto,
  TimetableConfigDto,
  TimetableSlotDto,
} from "../api/types";
import { Banner } from "./Feedback";

function formatPeriodOptionLabel(
  slot: TimetableSlotDto,
  config: TimetableConfigDto | null,
): string {
  const endPeriod = slot.periodNumber + Math.max(1, slot.periodSpan) - 1;
  const pTag =
    slot.periodSpan > 1
      ? `P${slot.periodNumber}-P${endPeriod}`
      : `P${slot.periodNumber}`;
  const startClock =
    config?.periods.find((p) => p.periodNumber === slot.periodNumber)?.startTime ?? "";
  const endClock =
    config?.periods.find((p) => p.periodNumber === endPeriod)?.endTime ?? startClock;
  const timeText =
    startClock && endClock ? ` (${formatTimeRange12h(startClock, endClock)})` : "";
  const orig =
    slot.faculty.map((f) => `${f.initials} (${f.fullName})`).join(", ") ||
    "Unassigned";
  return `Day ${slot.dayOrder} · ${pTag}${timeText} · ${slot.courseTitle} — ${orig}`;
}

export function SubstitutionFormCard({
  classes,
  classId,
  onChangeClassId,
  date,
  onChangeDate,
  calendarDay,
  slots,
  config,
  selectedSlotId,
  onChangeSlotId,
  facultyUsers,
  substituteFacultyId,
  onChangeSubstituteFacultyId,
  reason,
  onChangeReason,
  isSubmitting,
  error,
  onSubmit,
}: {
  readonly classes: readonly ClassSectionDto[];
  readonly classId: string;
  readonly onChangeClassId: (id: string) => void;
  readonly date: string;
  readonly onChangeDate: (d: string) => void;
  readonly calendarDay: CalendarDayDto | null;
  readonly slots: readonly TimetableSlotDto[];
  readonly config: TimetableConfigDto | null;
  readonly selectedSlotId: string;
  readonly onChangeSlotId: (id: string) => void;
  readonly facultyUsers: readonly ProvisionedUserDto[];
  readonly substituteFacultyId: string;
  readonly onChangeSubstituteFacultyId: (id: string) => void;
  readonly reason: string;
  readonly onChangeReason: (r: string) => void;
  readonly isSubmitting: boolean;
  readonly error: string | null;
  readonly onSubmit: (e: React.FormEvent) => void;
}) {
  const selectedSlot = slots.find((s) => s.id === selectedSlotId) ?? null;
  const origFacultyIds = new Set(
    (selectedSlot?.faculty ?? []).map((f) => f.facultyId),
  );
  const availableFaculty = facultyUsers.filter(
    (u) => u.isActive && u.faculty && !origFacultyIds.has(u.faculty.id),
  );

  return (
    <form
      onSubmit={onSubmit}
      className="hc-card"
      data-testid="substitution-form-card"
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
    >
      <div style={{ fontWeight: 700, fontSize: 15 }}>Assign Substitute Faculty</div>

      {error ? (
        <Banner
          tone="danger"
          title="Cannot assign substitute"
          message={error}
          testId="sub-form-error"
        />
      ) : null}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: 10,
        }}
      >
        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Class
          <select
            className="hc-select"
            data-testid="sub-class-select"
            value={classId}
            onChange={(e) => onChangeClassId(e.target.value)}
            style={{ marginTop: 4 }}
          >
            <option value="">Select class...</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.name}
              </option>
            ))}
          </select>
        </label>

        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Date
          {calendarDay?.dayOrder ? ` (Day Order ${calendarDay.dayOrder})` : ""}
          {calendarDay?.isHoliday ? " (Holiday)" : ""}
          <input
            type="date"
            className="hc-input"
            data-testid="sub-date-input"
            value={date}
            onChange={(e) => onChangeDate(e.target.value)}
            style={{ marginTop: 4 }}
          />
        </label>
      </div>

      <label style={{ fontSize: 13, fontWeight: 600 }}>
        Period / Timetable Slot
        <select
          className="hc-select"
          data-testid="sub-slot-select"
          value={selectedSlotId}
          onChange={(e) => onChangeSlotId(e.target.value)}
          disabled={slots.length === 0}
          style={{ marginTop: 4 }}
        >
          <option value="">
            {slots.length === 0
              ? "No published teaching slots for selection"
              : "Select period..."}
          </option>
          {slots.map((slot) => (
            <option key={slot.id} value={slot.id}>
              {formatPeriodOptionLabel(slot, config)}
            </option>
          ))}
        </select>
      </label>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: 10,
        }}
      >
        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Substitute Faculty
          <select
            className="hc-select"
            data-testid="sub-faculty-select"
            value={substituteFacultyId}
            onChange={(e) => onChangeSubstituteFacultyId(e.target.value)}
            style={{ marginTop: 4 }}
          >
            <option value="">Select active faculty...</option>
            {availableFaculty.map((u) => (
              <option key={u.faculty!.id} value={u.faculty!.id}>
                {u.faculty!.initials} · {u.fullName}
              </option>
            ))}
          </select>
        </label>

        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Reason (optional)
          <input
            type="text"
            className="hc-input"
            data-testid="sub-reason-input"
            placeholder="e.g., Faculty on academic duty"
            value={reason}
            onChange={(e) => onChangeReason(e.target.value)}
            style={{ marginTop: 4 }}
          />
        </label>
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          type="submit"
          className="hc-btn hc-btn-primary"
          data-testid="sub-submit-btn"
          disabled={isSubmitting || !selectedSlotId || !substituteFacultyId || !date}
        >
          {isSubmitting ? "Assigning..." : "Assign Substitute"}
        </button>
      </div>
    </form>
  );
}
