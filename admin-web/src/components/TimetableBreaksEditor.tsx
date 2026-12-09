import { computeDurationLabel } from "../api/timeFormat";
import type { TimetableBreakDto, TimetablePeriodDto } from "../api/types";
import { TimePicker12h } from "./TimePicker12h";

export function TimetableBreaksEditor({
  periods,
  breaks,
  invalidBreakIndices,
  onChange,
}: {
  readonly periods: readonly TimetablePeriodDto[];
  readonly breaks: readonly TimetableBreakDto[];
  readonly invalidBreakIndices?: ReadonlySet<number>;
  readonly onChange: (next: TimetableBreakDto[]) => void;
}) {
  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 8,
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 700 }}>
          Breaks &amp; Lunch Windows
        </span>
        <button
          type="button"
          className="hc-btn hc-btn-secondary"
          data-testid="add-break-btn"
          disabled={breaks.length >= 6}
          onClick={() =>
            onChange([
              ...breaks,
              {
                afterPeriod: Math.min(3, periods.length),
                label: "Break",
                durationLabel: computeDurationLabel("10:40", "10:55"),
                startTime: "10:40",
                endTime: "10:55",
              },
            ])
          }
        >
          + Add Break
        </button>
      </div>
      {breaks.length === 0 ? (
        <div style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}>
          No breaks configured.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {breaks.map((b, idx) => {
            const computedDuration = computeDurationLabel(
              b.startTime,
              b.endTime,
            );
            const isInvalid = Boolean(invalidBreakIndices?.has(idx));
            return (
              <div
                key={idx}
                data-testid={`break-row-${idx}`}
                data-invalid={isInvalid ? "true" : undefined}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  alignItems: "center",
                  padding: 8,
                  borderRadius: 10,
                  border: isInvalid
                    ? "2px solid var(--hc-danger-fg)"
                    : "1px solid var(--hc-border)",
                  background: isInvalid
                    ? "var(--hc-danger-bg)"
                    : "var(--hc-surface-muted)",
                }}
              >
                <select
                  className="hc-select"
                  aria-label={`Break ${idx + 1} after period`}
                  value={b.afterPeriod}
                  style={{ width: 108 }}
                  onChange={(e) =>
                    onChange(
                      breaks.map((item, i) =>
                        i === idx
                          ? { ...item, afterPeriod: Number(e.target.value) }
                          : item,
                      ),
                    )
                  }
                >
                  {periods.map((p) => (
                    <option key={p.periodNumber} value={p.periodNumber}>
                      After P{p.periodNumber}
                    </option>
                  ))}
                </select>
                <input
                  className="hc-input"
                  placeholder="Label (Lunch)"
                  aria-label={`Break ${idx + 1} label`}
                  data-testid={`break-${idx}-label`}
                  style={{ width: 130 }}
                  value={b.label}
                  onChange={(e) =>
                    onChange(
                      breaks.map((item, i) =>
                        i === idx ? { ...item, label: e.target.value } : item,
                      ),
                    )
                  }
                  required
                />
                <input
                  className="hc-input"
                  readOnly
                  aria-label={`Break ${idx + 1} duration`}
                  data-testid={`break-${idx}-duration`}
                  style={{ width: 88 }}
                  value={computedDuration || "Invalid"}
                />
                <TimePicker12h
                  label={`Break ${idx + 1} start`}
                  testId={`break-${idx}-start`}
                  value={b.startTime}
                  onChange={(nextStart) =>
                    onChange(
                      breaks.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              startTime: nextStart,
                              durationLabel:
                                computeDurationLabel(nextStart, item.endTime) ||
                                item.durationLabel,
                            }
                          : item,
                      ),
                    )
                  }
                />
                <TimePicker12h
                  label={`Break ${idx + 1} end`}
                  testId={`break-${idx}-end`}
                  value={b.endTime}
                  onChange={(nextEnd) =>
                    onChange(
                      breaks.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              endTime: nextEnd,
                              durationLabel:
                                computeDurationLabel(item.startTime, nextEnd) ||
                                item.durationLabel,
                            }
                          : item,
                      ),
                    )
                  }
                />
                <button
                  type="button"
                  className="hc-btn hc-btn-ghost"
                  onClick={() => onChange(breaks.filter((_, i) => i !== idx))}
                >
                  Remove
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
