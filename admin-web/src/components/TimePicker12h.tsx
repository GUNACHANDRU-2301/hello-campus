import { from24hParts, to24hString } from "../api/timeFormat";

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTES_60 = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0"),
);

export function TimePicker12h({
  label,
  value,
  onChange,
  testId,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (next24h: string) => void;
  readonly testId?: string;
}) {
  const parts = from24hParts(value);

  return (
    <div
      role="group"
      aria-label={label}
      data-testid={testId}
      style={{ display: "flex", alignItems: "center", gap: 4 }}
    >
      <select
        className="hc-select"
        aria-label={`${label} hour`}
        data-testid={testId ? `${testId}-hour` : undefined}
        value={parts.hour12}
        onChange={(e) =>
          onChange(
            to24hString(Number(e.target.value), parts.minute, parts.period),
          )
        }
        style={{ width: 64, padding: "6px 6px" }}
      >
        {HOURS_12.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span aria-hidden="true">:</span>
      <select
        className="hc-select"
        aria-label={`${label} minute`}
        data-testid={testId ? `${testId}-minute` : undefined}
        value={parts.minute}
        onChange={(e) =>
          onChange(to24hString(parts.hour12, e.target.value, parts.period))
        }
        style={{ width: 64, padding: "6px 6px" }}
      >
        {MINUTES_60.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <select
        className="hc-select"
        aria-label={`${label} period`}
        data-testid={testId ? `${testId}-period` : undefined}
        value={parts.period}
        onChange={(e) =>
          onChange(
            to24hString(
              parts.hour12,
              parts.minute,
              e.target.value as "AM" | "PM",
            ),
          )
        }
        style={{ width: 68, padding: "6px 6px" }}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}
