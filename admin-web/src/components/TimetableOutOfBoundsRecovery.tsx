import type { OutOfBoundsSlotIssue } from "../api/timetableSlotValidation";
import type { TimetableConfigDto, TimetableSlotDto } from "../api/types";

export function TimetableOutOfBoundsRecovery({
  config,
  issues,
  readOnly = false,
  onEditSlot,
  onTrimSlot,
  onRemoveSlot,
  onRemoveAll,
}: {
  readonly config: Pick<
    TimetableConfigDto,
    "dayOrderCycleLength" | "periodsPerDay"
  >;
  readonly issues: readonly OutOfBoundsSlotIssue[];
  readonly readOnly?: boolean;
  readonly onEditSlot: (slot: TimetableSlotDto) => void;
  readonly onTrimSlot: (slot: TimetableSlotDto, nextSpan: number) => void;
  readonly onRemoveSlot: (slot: TimetableSlotDto) => void;
  readonly onRemoveAll: () => void;
}) {
  if (issues.length === 0) return null;

  return (
    <div
      className="hc-card"
      data-testid="timetable-out-of-bounds-recovery"
      style={{
        borderColor: "var(--hc-warning-border)",
        background: "var(--hc-warning-bg)",
        color: "var(--hc-warning-fg)",
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div className="hc-page-head" style={{ gap: 10 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            {issues.length} Out-of-Bounds / Hidden Slot
            {issues.length === 1 ? "" : "s"} Detected
          </div>
          <div style={{ fontSize: 13 }}>
            Active schedule is {config.dayOrderCycleLength} day orders &times;{" "}
            {config.periodsPerDay} periods. These existing slots exceed the
            active bounds and are hidden from the grid, so Save Draft is blocked
            until you move, trim, or explicitly remove them.
          </div>
        </div>
        {!readOnly ? (
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            data-testid="recover-remove-all-btn"
            onClick={onRemoveAll}
          >
            Remove All Invalid ({issues.length})
          </button>
        ) : null}
      </div>

      <div className="hc-table-wrap">
        <table className="hc-table">
          <thead>
            <tr>
              <th>Coordinate</th>
              <th>Subject</th>
              <th>Room / Faculty</th>
              <th>Issue</th>
              {!readOnly ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {issues.map((item) => {
              const { slot, endPeriod, canTrimToFit, reason } = item;
              const coordLabel =
                slot.periodSpan > 1
                  ? `DO${slot.dayOrder} · P${slot.periodNumber}-P${endPeriod}`
                  : `DO${slot.dayOrder} · P${slot.periodNumber}`;
              const trimmedSpan = config.periodsPerDay - slot.periodNumber + 1;
              return (
                <tr
                  key={`oob-d${slot.dayOrder}-p${slot.periodNumber}`}
                  data-testid={`oob-slot-d${slot.dayOrder}-p${slot.periodNumber}`}
                >
                  <td>
                    <strong>{coordLabel}</strong>{" "}
                    <span className="hc-badge">{slot.slotType}</span>
                  </td>
                  <td>{slot.courseTitle}</td>
                  <td>
                    Room {slot.room}
                    {slot.faculty.length > 0
                      ? ` · ${slot.faculty.map((f) => f.initials).join(", ")}`
                      : ""}
                  </td>
                  <td>{reason}</td>
                  {!readOnly ? (
                    <td>
                      <div className="hc-row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="hc-btn hc-btn-secondary"
                          style={{ padding: "4px 8px", fontSize: 12 }}
                          data-testid={`recover-edit-d${slot.dayOrder}-p${slot.periodNumber}`}
                          onClick={() => onEditSlot(slot)}
                        >
                          Move / Edit
                        </button>
                        {canTrimToFit && trimmedSpan >= 1 ? (
                          <button
                            type="button"
                            className="hc-btn hc-btn-secondary"
                            style={{ padding: "4px 8px", fontSize: 12 }}
                            data-testid={`recover-trim-d${slot.dayOrder}-p${slot.periodNumber}`}
                            onClick={() => onTrimSlot(slot, trimmedSpan)}
                          >
                            Trim to P{slot.periodNumber}
                            {trimmedSpan > 1
                              ? `-P${config.periodsPerDay}`
                              : ""}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="hc-btn hc-btn-ghost"
                          style={{
                            padding: "4px 8px",
                            fontSize: 12,
                            color: "var(--hc-danger-fg)",
                          }}
                          data-testid={`recover-remove-d${slot.dayOrder}-p${slot.periodNumber}`}
                          onClick={() => onRemoveSlot(slot)}
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
