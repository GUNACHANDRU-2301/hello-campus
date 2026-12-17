import type { SlotTypeValue } from "../api/types";

const SLOT_TYPES: readonly SlotTypeValue[] = [
  "THEORY",
  "PRACTICAL",
  "PROJECT",
  "LIBRARY",
  "FREE",
];

export function TimetableSlotFields({
  slotType,
  onSlotTypeChange,
  showCoordinateSelectors = false,
  dayOrder,
  onDayOrderChange,
  dayOrderCycleLength,
  periodsPerDay,
  onPeriodNumberChange,
  periodNumber,
  maxSpan,
  periodSpanText,
  setPeriodSpanText,
  courseTitle,
  setCourseTitle,
  subjectSuggestions,
  room,
  setRoom,
  batchOrSection,
  setBatchOrSection,
}: {
  readonly slotType: SlotTypeValue;
  readonly onSlotTypeChange: (next: SlotTypeValue) => void;
  readonly showCoordinateSelectors?: boolean;
  readonly dayOrder: number;
  readonly onDayOrderChange?: (next: number) => void;
  readonly dayOrderCycleLength: number;
  readonly periodsPerDay: number;
  readonly onPeriodNumberChange?: (next: number) => void;
  readonly periodNumber: number;
  readonly maxSpan: number;
  readonly periodSpanText: string;
  readonly setPeriodSpanText: (v: string) => void;
  readonly courseTitle: string;
  readonly setCourseTitle: (v: string) => void;
  readonly subjectSuggestions: readonly string[];
  readonly room: string;
  readonly setRoom: (v: string) => void;
  readonly batchOrSection: string;
  readonly setBatchOrSection: (v: string) => void;
}) {
  const safeMaxSpan = Math.max(1, maxSpan);
  const spanChoices = Array.from({ length: maxSpan }, (_, idx) => idx + 1);
  const dayChoices = Array.from(
    { length: dayOrderCycleLength },
    (_, idx) => idx + 1,
  );
  const periodChoices = Array.from(
    { length: periodsPerDay },
    (_, idx) => idx + 1,
  );

  return (
    <>
      {showCoordinateSelectors && onDayOrderChange && onPeriodNumberChange ? (
        <div className="hc-grid-2">
          <label className="hc-field">
            <span>Day Order</span>
            <select
              className="hc-select"
              data-testid="slot-day-select"
              value={dayOrder}
              onChange={(e) =>
                onDayOrderChange(Number.parseInt(e.target.value, 10))
              }
            >
              {dayOrder < 1 || dayOrder > dayOrderCycleLength ? (
                <option value={dayOrder}>
                  Day {dayOrder} (out of range &gt; {dayOrderCycleLength})
                </option>
              ) : null}
              {dayChoices.map((d) => (
                <option key={d} value={d}>
                  Day {d}
                </option>
              ))}
            </select>
          </label>
          <label className="hc-field">
            <span>Start Period</span>
            <select
              className="hc-select"
              data-testid="slot-period-select"
              value={periodNumber}
              onChange={(e) =>
                onPeriodNumberChange(Number.parseInt(e.target.value, 10))
              }
            >
              {periodNumber < 1 || periodNumber > periodsPerDay ? (
                <option value={periodNumber}>
                  P{periodNumber} (out of range &gt; P{periodsPerDay})
                </option>
              ) : null}
              {periodChoices.map((p) => (
                <option key={p} value={p}>
                  P{p}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
      <div className="hc-grid-2">
        <label className="hc-field">
          <span>Slot Type</span>
          <select
            className="hc-select"
            data-testid="slot-type-select"
            value={slotType}
            onChange={(e) => onSlotTypeChange(e.target.value as SlotTypeValue)}
          >
            {SLOT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="hc-field">
          <span>
            Period Span ({maxSpan >= 1 ? `1-${safeMaxSpan}` : "Out of bounds"})
          </span>
          <input
            type="number"
            min={1}
            className="hc-input"
            data-testid="slot-span-input"
            value={periodSpanText}
            onChange={(e) => setPeriodSpanText(e.target.value)}
            required
          />
        </label>
      </div>
      {maxSpan > 1 ? (
        <div className="hc-field">
          <span>Fill across periods</span>
          <div className="hc-row" style={{ gap: 6, flexWrap: "wrap" }}>
            {spanChoices.map((span) => {
              const end = periodNumber + span - 1;
              const active = Number.parseInt(periodSpanText, 10) === span;
              return (
                <button
                  key={span}
                  type="button"
                  className={
                    active ? "hc-btn hc-btn-primary" : "hc-btn hc-btn-secondary"
                  }
                  style={{ fontSize: 12, padding: "4px 10px" }}
                  data-testid={`fill-span-${span}`}
                  onClick={() => setPeriodSpanText(String(span))}
                >
                  {span === 1 ? `P${periodNumber}` : `P${periodNumber}-P${end}`}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      <div className="hc-grid-2">
        <label className="hc-field">
          <span>Subject</span>
          <input
            className="hc-input"
            data-testid="slot-course-title"
            list="hc-subject-suggestions"
            placeholder="Major Project"
            value={courseTitle}
            onChange={(e) => setCourseTitle(e.target.value)}
            required
          />
          <datalist id="hc-subject-suggestions">
            {subjectSuggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label className="hc-field">
          <span>Room / Lab</span>
          <input
            className="hc-input"
            data-testid="slot-room"
            placeholder="C-204"
            value={room}
            onChange={(e) => setRoom(e.target.value)}
            required
          />
        </label>
      </div>
      <label className="hc-field">
        <span>Batch / Section (Optional)</span>
        <input
          className="hc-input"
          data-testid="slot-batch"
          placeholder="Batch B1"
          value={batchOrSection}
          onChange={(e) => setBatchOrSection(e.target.value)}
        />
      </label>
    </>
  );
}
