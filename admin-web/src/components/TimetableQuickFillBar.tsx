import { useState } from "react";

import { adminApi } from "../api/endpoints";
import {
  generateQuickFillSchedule,
  II_MCA_PRESET_PARAMS,
  type QuickFillParams,
} from "../api/timeFormat";
import type {
  ClassSectionDto,
  TimetableBreakDto,
  TimetablePeriodDto,
} from "../api/types";
import { TimePicker12h } from "./TimePicker12h";

export function TimetableQuickFillBar({
  classes,
  currentClassId,
  periodsCount,
  onApplySchedule,
  onCopyConfig,
}: {
  readonly classes: readonly ClassSectionDto[];
  readonly currentClassId: string;
  readonly periodsCount: number;
  readonly onApplySchedule: (
    nextPeriods: TimetablePeriodDto[],
    nextBreaks: TimetableBreakDto[],
  ) => void;
  readonly onCopyConfig: (config: {
    readonly dayOrderCycleLength: number;
    readonly periods: readonly TimetablePeriodDto[];
    readonly breaks: readonly TimetableBreakDto[];
  }) => void;
}) {
  const [firstStartTime, setFirstStartTime] = useState("09:00");
  const [periodMinsText, setPeriodMinsText] = useState("50");
  const [breakAfter, setBreakAfter] = useState("3");
  const [breakMinsText, setBreakMinsText] = useState("20");
  const [breakLabel, setBreakLabel] = useState("Break");
  const [copyClassId, setCopyClassId] = useState("");
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  const otherClasses = classes.filter((c) => c.id !== currentClassId);

  function applyQuickFill(overrideParams?: Partial<QuickFillParams>) {
    const gen = generateQuickFillSchedule({
      firstStartTime,
      periodLengthMinutes: Number.parseInt(periodMinsText, 10) || 50,
      periodsPerDay: periodsCount,
      breakAfterPeriod: breakAfter ? Number.parseInt(breakAfter, 10) : null,
      breakLengthMinutes: Number.parseInt(breakMinsText, 10) || 0,
      breakLabel: breakLabel.trim() || "Break",
      ...overrideParams,
    });
    onApplySchedule(gen.periods, gen.breaks);
  }

  async function handleCopyFromClass(targetId: string) {
    setCopyClassId(targetId);
    setCopyStatus(null);
    if (!targetId) return;
    try {
      const cfg = await adminApi.getTimetableConfig(targetId);
      onCopyConfig(cfg);
      setCopyStatus(`Copied timings (${cfg.periodsPerDay} periods).`);
    } catch {
      setCopyStatus("Selected class does not have saved timings yet.");
    }
  }

  return (
    <div
      data-testid="timetable-quickfill-bar"
      style={{
        padding: 12,
        borderRadius: 10,
        border: "1px solid var(--hc-border)",
        background: "var(--hc-surface-muted)",
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 700 }}>
          Quick-Fill &amp; Presets
        </span>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            data-testid="preset-ii-mca-btn"
            onClick={() => {
              setFirstStartTime(II_MCA_PRESET_PARAMS.firstStartTime);
              setPeriodMinsText(
                String(II_MCA_PRESET_PARAMS.periodLengthMinutes),
              );
              setBreakAfter(String(II_MCA_PRESET_PARAMS.breakAfterPeriod));
              setBreakMinsText(String(II_MCA_PRESET_PARAMS.breakLengthMinutes));
              setBreakLabel(II_MCA_PRESET_PARAMS.breakLabel);
              const gen = generateQuickFillSchedule(II_MCA_PRESET_PARAMS);
              onApplySchedule(gen.periods, gen.breaks);
            }}
          >
            Preset: II MCA (7 periods, P7 = 55m)
          </button>
          {otherClasses.length > 0 ? (
            <select
              className="hc-select"
              aria-label="Copy timings from another class"
              data-testid="copy-timings-select"
              value={copyClassId}
              onChange={(e) => void handleCopyFromClass(e.target.value)}
            >
              <option value="">Copy timings from another class...</option>
              {otherClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      </div>
      {copyStatus ? (
        <div
          data-testid="copy-timings-status"
          style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}
        >
          {copyStatus}
        </div>
      ) : null}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          alignItems: "end",
        }}
      >
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
            First Period Start
          </div>
          <TimePicker12h
            label="First period start"
            testId="qf-first-start"
            value={firstStartTime}
            onChange={setFirstStartTime}
          />
        </div>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>Period (min)</span>
          <input
            type="number"
            min={10}
            max={180}
            className="hc-input"
            data-testid="qf-period-mins"
            style={{ width: 84 }}
            value={periodMinsText}
            onChange={(e) => setPeriodMinsText(e.target.value)}
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>After Period</span>
          <select
            className="hc-select"
            data-testid="qf-break-after"
            style={{ width: 108 }}
            value={breakAfter}
            onChange={(e) => setBreakAfter(e.target.value)}
          >
            <option value="">No Break</option>
            {Array.from(
              { length: Math.max(1, periodsCount - 1) },
              (_, i) => i + 1,
            ).map((n) => (
              <option key={n} value={String(n)}>
                After P{n}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>Break (min)</span>
          <input
            type="number"
            min={0}
            max={120}
            className="hc-input"
            data-testid="qf-break-mins"
            style={{ width: 84 }}
            value={breakMinsText}
            onChange={(e) => setBreakMinsText(e.target.value)}
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>Break Label</span>
          <input
            className="hc-input"
            data-testid="qf-break-label"
            placeholder="Break"
            style={{ width: 112 }}
            value={breakLabel}
            onChange={(e) => setBreakLabel(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="hc-btn hc-btn-primary"
          data-testid="apply-quickfill-btn"
          onClick={() => applyQuickFill()}
        >
          Apply Quick-Fill
        </button>
      </div>
    </div>
  );
}
