import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { ApiHttpError } from "../api/apiClient";
import { getMonthBounds, shiftMonth } from "../api/calendarUtils";
import { adminApi } from "../api/endpoints";
import type { CalendarDayDto } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { getHodDepartmentIds, isCampusWideAdmin } from "../auth/roleUtils";
import { CalendarEditorCard } from "../components/CalendarEditorCard";
import { CalendarMonthGrid } from "../components/CalendarMonthGrid";
import { Banner } from "../components/Feedback";
import { useToast } from "../components/ToastProvider";

export function CalendarPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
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
      if (!existing || entry.departmentId !== null) map.set(entry.date, entry);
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
      const parsed = Number.parseInt(dayOrderText, 10);
      const dayOrder = Number.isFinite(parsed)
        ? Math.max(1, Math.min(10, parsed))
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
      const msg = saved.isHoliday
        ? `Saved holiday for ${saved.date} (${saved.holidayReason ?? "Holiday"}).`
        : `Saved Day Order ${saved.dayOrder ?? "-"} for ${saved.date}.`;
      setSuccessMsg(msg);
      showToast({ tone: "success", title: "Calendar Updated", message: msg });
      if (saved.date >= from && saved.date <= to) {
        queryClient.setQueryData<readonly CalendarDayDto[]>(
          ["calendar", from, to, scopeDeptId],
          (prev) => {
            const list = prev ?? [];
            const idx = list.findIndex(
              (item) =>
                item.date === saved.date && item.scopeKey === saved.scopeKey,
            );
            if (idx >= 0) {
              return list.map((item, i) => (i === idx ? saved : item));
            }
            return [...list, saved];
          },
        );
      }
      void queryClient.invalidateQueries({ queryKey: ["calendar"] });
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
    return campusAdmin ? all : all.filter((d) => hodDeptIds.includes(d.id));
  }, [campusAdmin, departmentsQuery.data, hodDeptIds]);

  return (
    <div className="hc-page" data-testid="calendar-page">
      <CalendarEditorCard
        campusAdmin={campusAdmin}
        month={month}
        onPrevMonth={() => setMonth((m) => shiftMonth(m, -1))}
        onNextMonth={() => setMonth((m) => shiftMonth(m, 1))}
        onMonthChange={setMonth}
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
        scopeDeptId={scopeDeptId}
        onScopeChange={setScopeDeptId}
        visibleDepartments={visibleDepartments}
        isHoliday={isHoliday}
        onHolidayChange={setIsHoliday}
        holidayReason={holidayReason}
        onHolidayReasonChange={setHolidayReason}
        dayOrderText={dayOrderText}
        onDayOrderChange={setDayOrderText}
        saving={upsertMutation.isPending}
        onSubmit={(e) => {
          e.preventDefault();
          upsertMutation.mutate();
        }}
      />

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

      <CalendarMonthGrid
        month={month}
        dates={dates}
        selectedDate={selectedDate}
        entryByDate={entryByDate}
        onSelectDate={selectDateForEdit}
      />
    </div>
  );
}
