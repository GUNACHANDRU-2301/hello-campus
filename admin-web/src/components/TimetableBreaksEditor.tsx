import type { TimetableBreakDto, TimetablePeriodDto } from "../api/types";

export function TimetableBreaksEditor({
  periods,
  breaks,
  onChange,
}: {
  readonly periods: readonly TimetablePeriodDto[];
  readonly breaks: readonly TimetableBreakDto[];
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
                durationLabel: "15 min",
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
          {breaks.map((b, idx) => (
            <div
              key={`${b.afterPeriod}-${idx}`}
              style={{
                display: "grid",
                gridTemplateColumns:
                  "100px minmax(110px, 1fr) 100px 110px 110px auto",
                gap: 8,
                alignItems: "center",
              }}
            >
              <select
                className="hc-select"
                aria-label={`Break ${idx + 1} after period`}
                value={b.afterPeriod}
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
                placeholder="20 min"
                aria-label={`Break ${idx + 1} duration`}
                value={b.durationLabel}
                onChange={(e) =>
                  onChange(
                    breaks.map((item, i) =>
                      i === idx
                        ? { ...item, durationLabel: e.target.value }
                        : item,
                    ),
                  )
                }
                required
              />
              <input
                type="time"
                className="hc-input"
                aria-label={`Break ${idx + 1} start`}
                value={b.startTime}
                onChange={(e) =>
                  onChange(
                    breaks.map((item, i) =>
                      i === idx ? { ...item, startTime: e.target.value } : item,
                    ),
                  )
                }
                required
              />
              <input
                type="time"
                className="hc-input"
                aria-label={`Break ${idx + 1} end`}
                value={b.endTime}
                onChange={(e) =>
                  onChange(
                    breaks.map((item, i) =>
                      i === idx ? { ...item, endTime: e.target.value } : item,
                    ),
                  )
                }
                required
              />
              <button
                type="button"
                className="hc-btn hc-btn-ghost"
                onClick={() => onChange(breaks.filter((_, i) => i !== idx))}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
