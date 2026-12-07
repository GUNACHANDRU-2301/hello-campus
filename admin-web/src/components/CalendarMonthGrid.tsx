import type { CalendarDayDto } from "../api/types";
import { StatusPill } from "./Feedback";

export function CalendarMonthGrid({
  month,
  dates,
  selectedDate,
  entryByDate,
  onSelectDate,
}: {
  readonly month: string;
  readonly dates: readonly string[];
  readonly selectedDate: string;
  readonly entryByDate: ReadonlyMap<string, CalendarDayDto>;
  readonly onSelectDate: (dateStr: string) => void;
}) {
  return (
    <div className="hc-card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12,
        }}
      >
        <span style={{ fontWeight: 700, fontSize: 15 }}>
          Month Grid ({month})
        </span>
        <span style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}>
          Click any day card to load and edit its Day Order or Holiday state.
        </span>
      </div>

      <div className="hc-cal-grid" data-testid="calendar-month-grid">
        {dates.map((dateStr) => {
          const entry = entryByDate.get(dateStr);
          const dayNum = Number(dateStr.slice(8, 10));
          return (
            <button
              key={dateStr}
              type="button"
              className="hc-cal-day"
              data-selected={selectedDate === dateStr}
              data-testid={`cal-cell-${dateStr}`}
              onClick={() => onSelectDate(dateStr)}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  width: "100%",
                }}
              >
                <strong style={{ fontSize: 14 }}>{dayNum}</strong>
                {entry ? (
                  <span
                    style={{ fontSize: 10, color: "var(--hc-text-secondary)" }}
                  >
                    {entry.departmentId ? "Dept" : "Campus"}
                  </span>
                ) : null}
              </div>
              {entry ? (
                entry.isHoliday ? (
                  <div style={{ marginTop: 6 }}>
                    <StatusPill label="Holiday" tone="danger" />
                    {entry.holidayReason ? (
                      <div
                        style={{
                          fontSize: 11,
                          color: "var(--hc-text-secondary)",
                          marginTop: 4,
                        }}
                      >
                        {entry.holidayReason}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div style={{ marginTop: 6 }}>
                    <StatusPill
                      label={`Day ${entry.dayOrder ?? "-"}`}
                      tone="success"
                    />
                  </div>
                )
              ) : (
                <div
                  style={{
                    fontSize: 11,
                    color: "var(--hc-text-secondary)",
                    marginTop: 6,
                  }}
                >
                  Unset
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
