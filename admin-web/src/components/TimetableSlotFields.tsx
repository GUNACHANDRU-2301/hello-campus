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
  const spanChoices = Array.from({ length: maxSpan }, (_, idx) => idx + 1);
  return (
    <>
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
          <span>Period Span (1-{maxSpan})</span>
          <input
            type="number"
            min={1}
            max={maxSpan}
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
