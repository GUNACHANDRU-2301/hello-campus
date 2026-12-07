import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { ApiHttpError } from "../api/apiClient";
import { adminApi } from "../api/endpoints";
import type { CalendarDayDto } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { getHodDepartmentIds, isCampusWideAdmin } from "../auth/roleUtils";
import { Banner, StatusPill } from "../components/Feedback";

function getMonthBounds(ym: string): {
  readonly from: string;
  readonly to: string;
  readonly dates: readonly string[];
} {
  const [yStr, mStr] = ym.split("-");
  const year = Number(yStr) || 2026;
  const monthIdx = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  const lastDay = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const mm = String(monthIdx + 1).padStart(2, "0");
  const dates = Array.from({ length: lastDay }, (_, i) => {
    const dd = String(i + 1).padStart(2, "0");
    return `${year}-${mm}-${dd}`;
  });
  return {
    from: dates[0]!,
    to: dates[dates.length - 1]!,
    dates,
  };
}

function shiftMonth(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split("-");
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + delta, 1));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function CalendarPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const campusAdmin = isCampusWideAdmin(user);
  const hodDeptIds = useMemo(
    () => (user ? getHodDepartmentIds(user) : []),
    [user],
  );

  const nowIso = new Date().toISOString().slice(0, 10);
  const [month, setMonth] = useState(nowIso.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(nowIso);
  const [scopeDeptId, setScopeDeptId] = useState<string>(
    campusAdmin ? "" : (hodDeptIds[0] ?? ""),
  );
  const [isHoliday, setIsHoliday] = useState(false);
  const [dayOrderText, setDayOrderText] = useState("1");
  const [holidayReason, setHolidayReason] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const departmentsQuery = useQuery({
    queryKey: ["departments"],
    queryFn: () => adminApi.listDepartments(),
  });

  useEffect(() => {
    if (!campusAdmin && !scopeDeptId && hodDeptIds.length > 0) {
      setScopeDeptId(hodDeptIds[0]!);
    }
  }, [campusAdmin, hodDeptIds, scopeDeptId]);

  const { from, to, dates } = useMemo(() => getMonthBounds(month), [month]);

  const calendarQuery = useQuery({
    queryKey: ["calendar", from, to, scopeDeptId],
    queryFn: () =>
      adminApi.listCalendarDays({
        from,
        to,
        ...(scopeDeptId ? { departmentId: scopeDeptId } : {}),
      }),
  });

  const entryByDate = useMemo(() => {
    const map = new Map<string, CalendarDayDto>();
    for (const entry of calendarQuery.data ?? []) {
      const existing = map.get(entry.date);
      // Prefer department override over CAMPUS default when both exist
      if (!existing || entry.departmentId !== null) {
        map.set(entry.date, entry);
      }
    }
    return map;
  }, [calendarQuery.data]);

  function selectDateForEdit(dateStr: string) {
    setSelectedDate(dateStr);
    setErrorMsg(null);
    setSuccessMsg(null);
    const entry = entryByDate.get(dateStr);
    if (entry) {
      setIsHoliday(entry.isHoliday);
      setDayOrderText(String(entry.dayOrder ?? 1));
      setHolidayReason(entry.holidayReason ?? "");
    } else {
      setIsHoliday(false);
      setHolidayReason("");
    }
  }

  const upsertMutation = useMutation({
    mutationFn: () => {
      if (!campusAdmin && !scopeDeptId) {
        return Promise.reject(
          new Error("HOD calendar edits require your department assignment."),
        );
      }
      const parsedDayOrder = Number.parseInt(dayOrderText, 10);
      const dayOrder = Number.isFinite(parsedDayOrder)
        ? Math.max(1, Math.min(10, parsedDayOrder))
        : 1;
      return adminApi.upsertCalendarDay({
        date: selectedDate,
        departmentId: scopeDeptId || null,
        isHoliday,
        dayOrder: isHoliday ? null : dayOrder,
        holidayReason: isHoliday ? holidayReason.trim() || "Holiday" : null,
      });
    },
    onMutate: () => {
      setErrorMsg(null);
      setSuccessMsg(null);
    },
    onSuccess: (saved) => {
      setSuccessMsg(
        saved.isHoliday
          ? `Saved holiday for ${saved.date} (${saved.holidayReason ?? "Holiday"}).`
          : `Saved Day Order ${saved.dayOrder ?? "-"} for ${saved.date}.`,
      );
      void queryClient.invalidateQueries({
        queryKey: ["calendar", from, to],
      });
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof ApiHttpError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Failed to save calendar date.",
      );
    },
  });

  const visibleDepartments = useMemo(() => {
    const all = departmentsQuery.data ?? [];
    if (campusAdmin) return all;
    return all.filter((d) => hodDeptIds.includes(d.id));
  }, [campusAdmin, departmentsQuery.data, hodDeptIds]);

  return (
    <div
      style={{ display: "flex", flexDirection: "column", gap: 18 }}
      data-testid="calendar-page"
    >
      <div className="hc-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 18 }}>
              Academic Day-Order &amp; Holiday Calendar
            </h2>
            <div style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}>
              {campusAdmin
                ? "Set Campus-wide default Day Orders/Holidays or override by Department."
                : "View Campus calendar defaults and set Day Orders or Holidays for your own Department."}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="cal-prev-month"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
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
                if (e.target.value) setMonth(e.target.value);
              }}
            />
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="cal-next-month"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
            >
              Next
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            upsertMutation.mutate();
          }}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
            gap: 12,
            alignItems: "end",
          }}
        >
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Date</span>
            <input
              type="date"
              className="hc-input"
              data-testid="cal-date-input"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              required
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Scope</span>
            <select
              className="hc-select"
              data-testid="cal-scope-select"
              value={scopeDeptId}
              onChange={(e) => setScopeDeptId(e.target.value)}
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
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              paddingBottom: 10,
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              data-testid="cal-holiday-checkbox"
              checked={isHoliday}
              onChange={(e) => setIsHoliday(e.target.checked)}
            />
            <span>Mark as Holiday</span>
          </label>

          {isHoliday ? (
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                Holiday Reason
              </span>
              <input
                className="hc-input"
                data-testid="cal-holiday-reason"
                placeholder="Founders Day"
                value={holidayReason}
                onChange={(e) => setHolidayReason(e.target.value)}
              />
            </label>
          ) : (
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                Day Order (1-10)
              </span>
              <input
                type="number"
                min={1}
                max={10}
                className="hc-input"
                data-testid="cal-day-order-input"
                value={dayOrderText}
                onChange={(e) => setDayOrderText(e.target.value)}
                required
              />
            </label>
          )}

          <button
            type="submit"
            className="hc-btn hc-btn-primary"
            data-testid="cal-save-btn"
            disabled={upsertMutation.isPending}
          >
            {upsertMutation.isPending ? "Saving..." : "Save Calendar Date"}
          </button>
        </form>
      </div>

      {errorMsg ? (
        <Banner
          tone="danger"
          title="Calendar Update Blocked"
          message={errorMsg}
          testId="cal-error-banner"
        />
      ) : null}

      {successMsg ? (
        <Banner
          tone="success"
          title="Calendar Updated"
          message={successMsg}
          testId="cal-success-banner"
        />
      ) : null}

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
                onClick={() => selectDateForEdit(dateStr)}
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
                      style={{
                        fontSize: 10,
                        color: "var(--hc-text-secondary)",
                      }}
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
    </div>
  );
}
