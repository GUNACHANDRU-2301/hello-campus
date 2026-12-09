import type { TimetablePeriodDto } from "../api/types";
import { TimePicker12h } from "./TimePicker12h";

export function TimetablePeriodsGrid({
  periods,
  onChangePeriod,
}: {
  readonly periods: readonly TimetablePeriodDto[];
  readonly onChangePeriod: (
    idx: number,
    patch: Partial<Pick<TimetablePeriodDto, "startTime" | "endTime">>,
  ) => void;
}) {
  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
        Period Timings (12-Hour AM/PM)
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(430px, 1fr))",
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
            <div
              style={{
                display: "flex",
                gap: 6,
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <TimePicker12h
                label={`Period ${p.periodNumber} start time`}
                testId={`period-${p.periodNumber}-start`}
                value={p.startTime}
                onChange={(startTime) => onChangePeriod(idx, { startTime })}
              />
              <span>–</span>
              <TimePicker12h
                label={`Period ${p.periodNumber} end time`}
                testId={`period-${p.periodNumber}-end`}
                value={p.endTime}
                onChange={(endTime) => onChangePeriod(idx, { endTime })}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
