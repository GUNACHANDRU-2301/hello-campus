import { useEffect, useState } from "react";

import {
  addMinutes24h,
  computeDurationLabel,
  type TimetableValidationIssue,
  validateTimetableTimings,
} from "../api/timeFormat";
import { splitSlotsByConfig } from "../api/timetableSlotValidation";
import type {
  ClassSectionDto,
  TimetableBreakDto,
  TimetableConfigDto,
  TimetablePeriodDto,
  TimetableSlotDto,
} from "../api/types";
import { Banner } from "./Feedback";
import { TimetableBreaksEditor } from "./TimetableBreaksEditor";
import { TimetablePeriodsGrid } from "./TimetablePeriodsGrid";
import { TimetableQuickFillBar } from "./TimetableQuickFillBar";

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
  classes = [],
  currentClassId = "",
  workingSlots = [],
  saving,
  onSave,
}: {
  readonly initialConfig: TimetableConfigDto;
  readonly classes?: readonly ClassSectionDto[];
  readonly currentClassId?: string;
  readonly workingSlots?: readonly TimetableSlotDto[];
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
  const [validationIssue, setValidationIssue] =
    useState<TimetableValidationIssue | null>(null);

  useEffect(() => {
    setCycleText(String(initialConfig.dayOrderCycleLength));
    setPeriods([...initialConfig.periods]);
    setPeriodsText(String(initialConfig.periods.length));
    setBreaks(normalizeBreaks(initialConfig.breaks));
    setValidationIssue(null);
  }, [initialConfig]);

  function handlePeriodCountChange(raw: string) {
    setPeriodsText(raw);
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const clamped = Math.max(1, Math.min(12, parsed));
    setValidationIssue(null);
    setPeriods((prev) => {
      if (clamped <= prev.length) return prev.slice(0, clamped);
      const next = [...prev];
      while (next.length < clamped) {
        const last = next[next.length - 1];
        const start = last ? last.endTime : "09:00";
        next.push({
          periodNumber: next.length + 1,
          startTime: start,
          endTime: addMinutes24h(start, 50),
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
        const issue = validateTimetableTimings(orderedPeriods, breaks);
        if (issue) {
          setValidationIssue(issue);
          return;
        }
        setValidationIssue(null);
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

      {validationIssue ? (
        <Banner
          tone="danger"
          title="Invalid Timings"
          message={validationIssue.message}
          testId="config-validation-error"
        />
      ) : null}
      {(() => {
        const parsedCycle = Number.parseInt(cycleText, 10);
        const targetCycle = Number.isFinite(parsedCycle)
          ? Math.max(1, Math.min(10, parsedCycle))
          : initialConfig.dayOrderCycleLength;
        const { invalidSlots } = splitSlotsByConfig(workingSlots, {
          dayOrderCycleLength: targetCycle,
          periodsPerDay: periods.length,
        });
        if (invalidSlots.length === 0) return null;
        const list = invalidSlots
          .map(
            (i) =>
              `DO${i.slot.dayOrder} P${i.slot.periodNumber}${i.slot.periodSpan > 1 ? `-P${i.endPeriod}` : ""} (${i.slot.courseTitle})`,
          )
          .join(", ");
        return (
          <Banner
            tone="warning"
            title="Existing Slots Exceed Pending Bounds"
            message={`${invalidSlots.length} slot(s) fall outside ${targetCycle} day orders × ${periods.length} periods: ${list}. Existing slots will be preserved in Recovery mode until you move, trim, or remove them.`}
            testId="config-out-of-bounds-warning"
          />
        );
      })()}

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

      <TimetableQuickFillBar
        classes={classes}
        currentClassId={currentClassId}
        periodsCount={periods.length}
        onApplySchedule={(nextPeriods, nextBreaks) => {
          setValidationIssue(null);
          setPeriods(nextPeriods);
          setPeriodsText(String(nextPeriods.length));
          setBreaks(normalizeBreaks(nextBreaks));
        }}
        onCopyConfig={(cfg) => {
          setValidationIssue(null);
          setCycleText(String(cfg.dayOrderCycleLength));
          setPeriods([...cfg.periods]);
          setPeriodsText(String(cfg.periods.length));
          setBreaks(normalizeBreaks(cfg.breaks));
        }}
      />

      <TimetablePeriodsGrid
        periods={periods}
        invalidPeriodNumbers={validationIssue?.invalidPeriods}
        onChangePeriod={(idx, patch) => {
          setValidationIssue(null);
          setPeriods((prev) =>
            prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
          );
        }}
      />

      <TimetableBreaksEditor
        periods={periods}
        breaks={breaks}
        invalidBreakIndices={validationIssue?.invalidBreaks}
        onChange={(nextBreaks) => {
          setValidationIssue(null);
          setBreaks(nextBreaks);
        }}
      />
    </form>
  );
}
