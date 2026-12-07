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
  maxSpan,
  periodSpanText,
  setPeriodSpanText,
  courseCode,
  setCourseCode,
  courseTitle,
  setCourseTitle,
  room,
  setRoom,
  batchOrSection,
  setBatchOrSection,
}: {
  readonly slotType: SlotTypeValue;
  readonly onSlotTypeChange: (next: SlotTypeValue) => void;
  readonly maxSpan: number;
  readonly periodSpanText: string;
  readonly setPeriodSpanText: (v: string) => void;
  readonly courseCode: string;
  readonly setCourseCode: (v: string) => void;
  readonly courseTitle: string;
  readonly setCourseTitle: (v: string) => void;
  readonly room: string;
  readonly setRoom: (v: string) => void;
  readonly batchOrSection: string;
  readonly setBatchOrSection: (v: string) => void;
}) {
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
      <div className="hc-grid-2">
        <label className="hc-field">
          <span>Course Code</span>
          <input
            className="hc-input"
            data-testid="slot-course-code"
            placeholder="CS201"
            value={courseCode}
            onChange={(e) => setCourseCode(e.target.value)}
            required
          />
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
      <div className="hc-grid-2">
        <label className="hc-field">
          <span>Course Title</span>
          <input
            className="hc-input"
            data-testid="slot-course-title"
            placeholder="Operating Systems"
            value={courseTitle}
            onChange={(e) => setCourseTitle(e.target.value)}
            required
          />
        </label>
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
      </div>
    </>
  );
}
