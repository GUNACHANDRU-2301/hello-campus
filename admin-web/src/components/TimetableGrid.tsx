import type React from "react";

import { formatTimeRange12h } from "../api/timeFormat";
import type {
  SlotTypeValue,
  TimetableConfigDto,
  TimetableSlotDto,
} from "../api/types";
import { StatusPill } from "./Feedback";

function slotTone(
  type: SlotTypeValue,
): "info" | "warning" | "success" | "neutral" | "danger" {
  if (type === "PRACTICAL") return "warning";
  if (type === "PROJECT") return "success";
  if (type === "THEORY") return "info";
  return "neutral";
}

export function TimetableGrid({
  config,
  slots,
  conflictCoords,
  readOnly = false,
  onAddSlot,
  onEditSlot,
  onCopyDayRow,
}: {
  readonly config: TimetableConfigDto;
  readonly slots: readonly TimetableSlotDto[];
  readonly conflictCoords: ReadonlySet<string>;
  readonly readOnly?: boolean;
  readonly onAddSlot: (dayOrder: number, periodNumber: number) => void;
  readonly onEditSlot: (slot: TimetableSlotDto) => void;
  readonly onCopyDayRow?: (
    sourceDayOrder: number,
    targetDayOrder: number,
  ) => void;
}) {
  const days = Array.from(
    { length: config.dayOrderCycleLength },
    (_, i) => i + 1,
  );
  const periods = config.periods;

  return (
    <div className="hc-card">
      <div style={{ fontWeight: 700, marginBottom: 10, fontSize: 15 }}>
        Day Order × Period Grid ({slots.length} slot
        {slots.length === 1 ? "" : "s"})
      </div>
      <div className="hc-table-wrap">
        <table className="hc-tt-table" data-testid="timetable-grid">
          <thead>
            <tr>
              <th className="hc-tt-th" style={{ width: 92 }}>
                Day / Period
              </th>
              {periods.map((p) => {
                const breaksAfter = config.breaks.filter(
                  (b) => b.afterPeriod === p.periodNumber,
                );
                return (
                  <th
                    key={p.periodNumber}
                    className="hc-tt-th"
                    style={
                      breaksAfter.length > 0
                        ? { borderRight: "3px dashed var(--hc-accent-text)" }
                        : undefined
                    }
                  >
                    <div>P{p.periodNumber}</div>
                    <div
                      style={{
                        fontWeight: 500,
                        color: "var(--hc-text-secondary)",
                      }}
                    >
                      {formatTimeRange12h(p.startTime, p.endTime)}
                    </div>
                    {breaksAfter.map((b, idx) => (
                      <div
                        key={`${b.label}-${idx}`}
                        style={{
                          marginTop: 4,
                          fontSize: 10,
                          color: "var(--hc-accent-text)",
                          fontWeight: 700,
                        }}
                      >
                        After P{p.periodNumber}: {b.label} (
                        {formatTimeRange12h(b.startTime, b.endTime)})
                      </div>
                    ))}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {days.map((dayOrder) => {
              const daySlots = slots.filter((s) => s.dayOrder === dayOrder);
              const cells: React.ReactNode[] = [];
              let pNum = 1;
              while (pNum <= periods.length) {
                const slot = daySlots.find((s) => s.periodNumber === pNum);
                if (slot) {
                  const maxRenderSpan = Math.max(1, periods.length - pNum + 1);
                  const clipped = slot.periodSpan > maxRenderSpan;
                  const renderSpan = Math.max(
                    1,
                    Math.min(slot.periodSpan, maxRenderSpan),
                  );
                  const hasConflict =
                    clipped ||
                    conflictCoords.has(`${dayOrder}:${slot.periodNumber}`);
                  cells.push(
                    <td
                      key={`d${dayOrder}-p${pNum}`}
                      colSpan={renderSpan}
                      className={`hc-tt-cell${hasConflict ? " hc-tt-cell-conflict" : ""}`}
                      data-testid={`grid-slot-d${dayOrder}-p${pNum}`}
                    >
                      <div
                        className="hc-page-head"
                        style={{ gap: 4, marginBottom: 4 }}
                      >
                        <StatusPill
                          label={
                            slot.periodSpan > 1
                              ? `${slot.slotType} ×${slot.periodSpan}`
                              : slot.slotType
                          }
                          tone={clipped ? "danger" : slotTone(slot.slotType)}
                        />
                        {!readOnly ? (
                          <button
                            type="button"
                            className="hc-btn hc-btn-ghost"
                            style={{ padding: "2px 8px", fontSize: 11 }}
                            data-testid={`edit-slot-d${dayOrder}-p${pNum}`}
                            onClick={() => onEditSlot(slot)}
                          >
                            Edit
                          </button>
                        ) : null}
                      </div>
                      {clipped ? (
                        <div
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: "var(--hc-danger-fg)",
                            marginBottom: 2,
                          }}
                        >
                          Exceeds P{periods.length} (P{slot.periodNumber}-P
                          {slot.periodNumber + slot.periodSpan - 1})
                        </div>
                      ) : null}
                      <div className="hc-tt-title">{slot.courseTitle}</div>
                      <div style={{ fontSize: 11 }}>
                        Room {slot.room}
                        {slot.batchOrSection ? ` · ${slot.batchOrSection}` : ""}
                      </div>
                      {slot.faculty.length > 0 ? (
                        <div
                          className="hc-row"
                          style={{ marginTop: 4, gap: 4 }}
                        >
                          {slot.faculty.map((f) => (
                            <span
                              key={f.facultyId}
                              className="hc-badge"
                              style={{
                                fontSize: 11,
                                background: "var(--hc-surface-muted)",
                                borderColor: "var(--hc-border)",
                              }}
                            >
                              {f.initials}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </td>,
                  );
                  pNum += renderSpan;
                } else {
                  const cur = pNum;
                  cells.push(
                    <td
                      key={`d${dayOrder}-p${cur}`}
                      className="hc-tt-cell"
                      style={{ verticalAlign: "middle", textAlign: "center" }}
                    >
                      {!readOnly ? (
                        <button
                          type="button"
                          className="hc-btn hc-btn-ghost"
                          style={{ fontSize: 12, padding: "6px 10px" }}
                          data-testid={`add-slot-d${dayOrder}-p${cur}`}
                          onClick={() => onAddSlot(dayOrder, cur)}
                        >
                          + Add
                        </button>
                      ) : (
                        <span
                          style={{
                            color: "var(--hc-text-secondary)",
                            fontSize: 12,
                          }}
                        >
                          —
                        </span>
                      )}
                    </td>,
                  );
                  pNum += 1;
                }
              }
              return (
                <tr key={dayOrder}>
                  <td className="hc-tt-day">
                    <div>Day {dayOrder}</div>
                    {!readOnly && onCopyDayRow && days.length > 1 ? (
                      <select
                        className="hc-select"
                        aria-label={`Copy Day ${dayOrder} row`}
                        data-testid={`copy-row-${dayOrder}`}
                        value=""
                        style={{
                          marginTop: 4,
                          fontSize: 11,
                          padding: "2px 6px",
                        }}
                        onChange={(e) => {
                          const target = Number.parseInt(e.target.value, 10);
                          if (Number.isFinite(target) && target !== dayOrder) {
                            onCopyDayRow(dayOrder, target);
                          }
                        }}
                      >
                        <option value="">Copy to…</option>
                        {days
                          .filter((d) => d !== dayOrder)
                          .map((d) => (
                            <option key={d} value={d}>
                              Day {d}
                            </option>
                          ))}
                      </select>
                    ) : null}
                  </td>
                  {cells}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
