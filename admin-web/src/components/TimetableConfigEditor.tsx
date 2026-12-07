import { useEffect, useState } from "react";

import type {
  TimetableBreakDto,
  TimetableConfigDto,
  TimetablePeriodDto,
} from "../api/types";

function addMinutes(hhmm: string, mins: number): string {
  const [hStr, mStr] = hhmm.split(":");
  const total = Number(hStr) * 60 + Number(mStr) + mins;
  const clamped = Math.min(total, 23 * 60 + 59);
  const hh = String(Math.floor(clamped / 60)).padStart(2, "0");
  const mm = String(clamped % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function TimetableConfigEditor({
  initialConfig,
  saving,
  onSave,
}: {
  readonly initialConfig: TimetableConfigDto;
  readonly saving: boolean;
  readonly onSave: (config: {
    readonly dayOrderCycleLength: number;
    readonly periodsPerDay: number;
    readonly periods: readonly TimetablePeriodDto[];
    readonly breaks: readonly TimetableBreakDto[];
  }) => void;
}) {
  const [cycleText, setCycleText] = useState(
    String(initialConfig.dayOrderCycleLength),
  );
  const [periods, setPeriods] = useState<TimetablePeriodDto[]>([
    ...initialConfig.periods,
  ]);
  const [periodsText, setPeriodsText] = useState(
    String(initialConfig.periods.length),
  );
  const [breaks, setBreaks] = useState<TimetableBreakDto[]>([
    ...initialConfig.breaks,
  ]);

  useEffect(() => {
    setCycleText(String(initialConfig.dayOrderCycleLength));
    setPeriods([...initialConfig.periods]);
    setPeriodsText(String(initialConfig.periods.length));
    setBreaks([...initialConfig.breaks]);
  }, [initialConfig]);

  function handlePeriodCountChange(raw: string) {
    setPeriodsText(raw);
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const clamped = Math.max(1, Math.min(12, parsed));
    setPeriods((prev) => {
      if (clamped <= prev.length) return prev.slice(0, clamped);
      const next = [...prev];
      while (next.length < clamped) {
        const last = next[next.length - 1];
        const start = last ? last.endTime : "09:00";
        next.push({
          periodNumber: next.length + 1,
          startTime: start,
          endTime: addMinutes(start, 50),
        });
      }
      return next;
    });
  }

  return (
    <form
      className="hc-card"
      data-testid="timetable-config-form"
      onSubmit={(e) => {
        e.preventDefault();
        const parsedCycle = Number.parseInt(cycleText, 10);
        const dayOrderCycleLength = Number.isFinite(parsedCycle)
          ? Math.max(1, Math.min(10, parsedCycle))
          : 6;
        onSave({
          dayOrderCycleLength,
          periodsPerDay: periods.length,
          periods: periods.map((p, idx) => ({ ...p, periodNumber: idx + 1 })),
          breaks,
        });
      }}
      style={{ display: "flex", flexDirection: "column", gap: 16 }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: 16 }}>
            Timetable Schedule Configuration
          </h3>
          <div style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}>
            Configure day-order cycle length, period timings, and lunch/short
            breaks.
          </div>
        </div>
        <button
          type="submit"
          className="hc-btn hc-btn-primary"
          data-testid="save-config-btn"
          disabled={saving}
        >
          {saving ? "Saving..." : "Save Configuration"}
        </button>
      </div>

      <div className="hc-grid-2">
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            Day-Order Cycle Length (1-10)
          </span>
          <input
            type="number"
            min={1}
            max={10}
            className="hc-input"
            data-testid="config-cycle-input"
            value={cycleText}
            onChange={(e) => setCycleText(e.target.value)}
            required
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            Periods Per Day (1-12)
          </span>
          <input
            type="number"
            min={1}
            max={12}
            className="hc-input"
            data-testid="config-periods-count-input"
            value={periodsText}
            onChange={(e) => handlePeriodCountChange(e.target.value)}
            required
          />
        </label>
      </div>

      <div>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
          Period Timings (24h HH:mm)
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
            gap: 10,
          }}
        >
          {periods.map((p, idx) => (
            <div
              key={p.periodNumber}
              style={{
                padding: 10,
                borderRadius: 10,
                border: "1px solid var(--hc-border)",
                background: "var(--hc-surface-muted)",
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700 }}>
                Period {p.periodNumber}
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input
                  type="time"
                  className="hc-input"
                  aria-label={`Period ${p.periodNumber} start time`}
                  data-testid={`period-${p.periodNumber}-start`}
                  value={p.startTime}
                  onChange={(e) =>
                    setPeriods((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, startTime: e.target.value }
                          : item,
                      ),
                    )
                  }
                  required
                />
                <span>-</span>
                <input
                  type="time"
                  className="hc-input"
                  aria-label={`Period ${p.periodNumber} end time`}
                  data-testid={`period-${p.periodNumber}-end`}
                  value={p.endTime}
                  onChange={(e) =>
                    setPeriods((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, endTime: e.target.value } : item,
                      ),
                    )
                  }
                  required
                />
              </div>
            </div>
          ))}
        </div>
      </div>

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
              setBreaks((prev) => [
                ...prev,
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
                    setBreaks((prev) =>
                      prev.map((item, i) =>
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
                    setBreaks((prev) =>
                      prev.map((item, i) =>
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
                    setBreaks((prev) =>
                      prev.map((item, i) =>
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
                    setBreaks((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, startTime: e.target.value }
                          : item,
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
                    setBreaks((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, endTime: e.target.value } : item,
                      ),
                    )
                  }
                  required
                />
                <button
                  type="button"
                  className="hc-btn hc-btn-ghost"
                  onClick={() =>
                    setBreaks((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </form>
  );
}
