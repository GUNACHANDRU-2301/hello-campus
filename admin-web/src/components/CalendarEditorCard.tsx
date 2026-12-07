import type { DepartmentDto } from "../api/types";

export function CalendarEditorCard({
  campusAdmin,
  month,
  onPrevMonth,
  onNextMonth,
  onMonthChange,
  selectedDate,
  onDateChange,
  scopeDeptId,
  onScopeChange,
  visibleDepartments,
  isHoliday,
  onHolidayChange,
  holidayReason,
  onHolidayReasonChange,
  dayOrderText,
  onDayOrderChange,
  saving,
  onSubmit,
}: {
  readonly campusAdmin: boolean;
  readonly month: string;
  readonly onPrevMonth: () => void;
  readonly onNextMonth: () => void;
  readonly onMonthChange: (ym: string) => void;
  readonly selectedDate: string;
  readonly onDateChange: (d: string) => void;
  readonly scopeDeptId: string;
  readonly onScopeChange: (id: string) => void;
  readonly visibleDepartments: readonly DepartmentDto[];
  readonly isHoliday: boolean;
  readonly onHolidayChange: (v: boolean) => void;
  readonly holidayReason: string;
  readonly onHolidayReasonChange: (v: string) => void;
  readonly dayOrderText: string;
  readonly onDayOrderChange: (v: string) => void;
  readonly saving: boolean;
  readonly onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <div className="hc-card hc-form">
      <div className="hc-page-head">
        <div>
          <h1 style={{ margin: 0, fontSize: 18 }}>
            Academic Day-Order &amp; Holiday Calendar
          </h1>
          <div className="hc-subtitle" style={{ fontSize: 13 }}>
            {campusAdmin
              ? "Set Campus-wide default Day Orders/Holidays or override by Department."
              : "View Campus defaults and set Day Orders or Holidays for your own Department."}
          </div>
        </div>
        <div className="hc-row">
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            data-testid="cal-prev-month"
            onClick={onPrevMonth}
          >
            Prev
          </button>
          <input
            type="month"
            className="hc-input"
            aria-label="Month"
            data-testid="cal-month-input"
            style={{ width: 160 }}
            value={month}
            onChange={(e) => {
              if (e.target.value) onMonthChange(e.target.value);
            }}
          />
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            data-testid="cal-next-month"
            onClick={onNextMonth}
          >
            Next
          </button>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="hc-grid-fields"
        style={{ alignItems: "end" }}
      >
        <label className="hc-field">
          <span>Date</span>
          <input
            type="date"
            className="hc-input"
            data-testid="cal-date-input"
            value={selectedDate}
            onChange={(e) => onDateChange(e.target.value)}
            required
          />
        </label>
        <label className="hc-field">
          <span>Scope</span>
          <select
            className="hc-select"
            data-testid="cal-scope-select"
            value={scopeDeptId}
            onChange={(e) => onScopeChange(e.target.value)}
          >
            {campusAdmin ? (
              <option value="">Campus-wide (Default)</option>
            ) : null}
            {visibleDepartments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </label>
        <label
          className="hc-row"
          style={{ paddingBottom: 10, fontSize: 14, fontWeight: 600 }}
        >
          <input
            type="checkbox"
            data-testid="cal-holiday-checkbox"
            checked={isHoliday}
            onChange={(e) => onHolidayChange(e.target.checked)}
          />
          <span>Mark as Holiday</span>
        </label>
        {isHoliday ? (
          <label className="hc-field">
            <span>Holiday Reason</span>
            <input
              className="hc-input"
              data-testid="cal-holiday-reason"
              placeholder="Founders Day"
              value={holidayReason}
              onChange={(e) => onHolidayReasonChange(e.target.value)}
            />
          </label>
        ) : (
          <label className="hc-field">
            <span>Day Order (1-10)</span>
            <input
              type="number"
              min={1}
              max={10}
              className="hc-input"
              data-testid="cal-day-order-input"
              value={dayOrderText}
              onChange={(e) => onDayOrderChange(e.target.value)}
              required
            />
          </label>
        )}
        <button
          type="submit"
          className="hc-btn hc-btn-primary"
          data-testid="cal-save-btn"
          disabled={saving}
        >
          {saving ? "Saving..." : "Save Calendar Date"}
        </button>
      </form>
    </div>
  );
}
