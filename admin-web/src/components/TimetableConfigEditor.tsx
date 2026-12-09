import { useEffect, useState } from "react";

import {
  computeDurationLabel,
  validateTimetableTimings,
} from "../api/timeFormat";
import type {
  TimetableBreakDto,
  TimetableConfigDto,
  TimetablePeriodDto,
} from "../api/types";
import { Banner } from "./Feedback";
import { TimetableBreaksEditor } from "./TimetableBreaksEditor";
import { TimetablePeriodsGrid } from "./TimetablePeriodsGrid";

function addMinutes(hhmm: string, mins: number): string {
  const [hStr, mStr] = hhmm.split(":");
  const total = Number(hStr) * 60 + Number(mStr) + mins;
  const clamped = Math.min(total, 23 * 60 + 59);
  const hh = String(Math.floor(clamped / 60)).padStart(2, "0");
  const mm = String(clamped % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function normalizeBreaks(
  list: readonly TimetableBreakDto[],
): TimetableBreakDto[] {
  return list.map((b) => ({
    ...b,
    durationLabel:
      computeDurationLabel(b.startTime, b.endTime) ||
      b.durationLabel ||
      "Break",
  }));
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
  const [breaks, setBreaks] = useState<TimetableBreakDto[]>(() =>
    normalizeBreaks(initialConfig.breaks),
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setCycleText(String(initialConfig.dayOrderCycleLength));
    setPeriods([...initialConfig.periods]);
    setPeriodsText(String(initialConfig.periods.length));
    setBreaks(normalizeBreaks(initialConfig.breaks));
    setValidationError(null);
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
        const orderedPeriods = periods.map((p, idx) => ({
          ...p,
          periodNumber: idx + 1,
        }));
        const timingErr = validateTimetableTimings(orderedPeriods, breaks);
        if (timingErr) {
          setValidationError(timingErr);
          return;
        }
        setValidationError(null);
        const parsedCycle = Number.parseInt(cycleText, 10);
        const dayOrderCycleLength = Number.isFinite(parsedCycle)
          ? Math.max(1, Math.min(10, parsedCycle))
          : 6;
        onSave({
          dayOrderCycleLength,
          periodsPerDay: orderedPeriods.length,
          periods: orderedPeriods,
          breaks: normalizeBreaks(breaks),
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

      {validationError ? (
        <Banner
          tone="danger"
          title="Invalid Timings"
          message={validationError}
          testId="config-validation-error"
        />
      ) : null}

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

      <TimetablePeriodsGrid
        periods={periods}
        onChangePeriod={(idx, patch) => {
          setValidationError(null);
          setPeriods((prev) =>
            prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
          );
        }}
      />

      <TimetableBreaksEditor
        periods={periods}
        breaks={breaks}
        onChange={(nextBreaks) => {
          setValidationError(null);
          setBreaks(nextBreaks);
        }}
      />
    </form>
  );
}
