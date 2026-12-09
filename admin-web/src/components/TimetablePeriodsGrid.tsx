import { addMinutes24h, toMinutes24h } from "../api/timeFormat";
import type { TimetablePeriodDto } from "../api/types";
import { TimePicker12h } from "./TimePicker12h";

export function TimetablePeriodsGrid({
  periods,
  invalidPeriodNumbers,
  onChangePeriod,
}: {
  readonly periods: readonly TimetablePeriodDto[];
  readonly invalidPeriodNumbers?: ReadonlySet<number>;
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
        {periods.map((p, idx) => {
          const startMin = toMinutes24h(p.startTime);
          const endMin = toMinutes24h(p.endTime);
          const lenMins =
            startMin !== null && endMin !== null && endMin > startMin
              ? endMin - startMin
              : 0;
          const isInvalid = Boolean(invalidPeriodNumbers?.has(p.periodNumber));

          return (
            <div
              key={p.periodNumber}
              data-testid={`period-card-${p.periodNumber}`}
              data-invalid={isInvalid ? "true" : undefined}
              style={{
                padding: 10,
                borderRadius: 10,
                border: isInvalid
                  ? "2px solid var(--hc-danger-fg)"
                  : "1px solid var(--hc-border)",
                background: isInvalid
                  ? "var(--hc-danger-bg)"
                  : "var(--hc-surface-muted)",
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 700 }}>
                  Period {p.periodNumber}
                </span>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    fontSize: 11,
                  }}
                >
                  <span>Length</span>
                  <input
                    type="number"
                    min={10}
                    max={180}
                    className="hc-input"
                    aria-label={`Period ${p.periodNumber} length minutes`}
                    data-testid={`period-${p.periodNumber}-length`}
                    style={{ width: 64, padding: "3px 6px", fontSize: 12 }}
                    value={lenMins > 0 ? lenMins : ""}
                    onChange={(e) => {
                      const mins = Number.parseInt(e.target.value, 10);
                      if (Number.isFinite(mins) && mins >= 10 && mins <= 180) {
                        onChangePeriod(idx, {
                          endTime: addMinutes24h(p.startTime, mins),
                        });
                      }
                    }}
                  />
                  <span>min</span>
                </label>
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
          );
        })}
      </div>
    </div>
  );
}
