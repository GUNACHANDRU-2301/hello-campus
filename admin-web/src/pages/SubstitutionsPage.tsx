import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { ApiHttpError } from "../api/apiClient";
import { adminApi } from "../api/endpoints";
import {
  type SubstitutionDto,
  substitutionsWebApi,
} from "../api/substitutionsEndpoints";
import { useAuth } from "../auth/AuthContext";
import { getHodDepartmentIds, isCampusWideAdmin } from "../auth/roleUtils";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { SubstitutionFormCard } from "../components/SubstitutionFormCard";
import { SubstitutionListSection } from "../components/SubstitutionListSection";
import { useToast } from "../components/ToastProvider";

export function SubstitutionsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const campusAdmin = isCampusWideAdmin(user);
  const hodDeptIds = useMemo(
    () => (user ? getHodDepartmentIds(user) : []),
    [user],
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(todayIso);
  const [selectedSlotId, setSelectedSlotId] = useState("");
  const [substituteFacultyId, setSubstituteFacultyId] = useState("");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<SubstitutionDto | null>(
    null,
  );
  const [cancelError, setCancelError] = useState<string | null>(null);

  const classesQuery = useQuery({
    queryKey: ["classes"],
    queryFn: () => adminApi.listClasses(),
  });
  const scopedClasses = useMemo(() => {
    const all = classesQuery.data ?? [];
    return campusAdmin
      ? all
      : all.filter((c) => hodDeptIds.includes(c.departmentId));
  }, [campusAdmin, classesQuery.data, hodDeptIds]);

  useEffect(() => {
    if (!classId && scopedClasses.length > 0) setClassId(scopedClasses[0]!.id);
  }, [classId, scopedClasses]);

  const selectedClass = scopedClasses.find((c) => c.id === classId) ?? null;

  const usersQuery = useQuery({
    queryKey: ["users", "all"],
    queryFn: () => adminApi.listUsers(),
  });
  const facultyUsers = useMemo(
    () => (usersQuery.data ?? []).filter((u) => u.faculty),
    [usersQuery.data],
  );

  const ttQuery = useQuery({
    queryKey: ["published-timetable", classId],
    enabled: Boolean(classId),
    queryFn: () => adminApi.getPublishedTimetable(classId),
  });

  const calendarQuery = useQuery({
    queryKey: ["calendar", date, selectedClass?.departmentId ?? ""],
    enabled: Boolean(date),
    queryFn: () =>
      adminApi.listCalendarDays({
        from: date,
        to: date,
        ...(selectedClass?.departmentId
          ? { departmentId: selectedClass.departmentId }
          : {}),
      }),
  });
  const matchingCal = useMemo(() => {
    const entries = calendarQuery.data ?? [];
    return entries.find((e) => e.departmentId !== null) ?? entries[0] ?? null;
  }, [calendarQuery.data]);

  const availableSlots = useMemo(() => {
    const raw = (ttQuery.data?.timetable?.slots ?? []).filter(
      (s) => Boolean(s.id) && s.slotType !== "FREE" && s.faculty.length > 0,
    );
    if (matchingCal?.dayOrder) {
      const dayMatches = raw.filter((s) => s.dayOrder === matchingCal.dayOrder);
      if (dayMatches.length > 0) return dayMatches;
    }
    return raw;
  }, [matchingCal?.dayOrder, ttQuery.data?.timetable?.slots]);

  useEffect(() => {
    if (
      availableSlots.length > 0 &&
      !availableSlots.some((s) => s.id === selectedSlotId)
    ) {
      setSelectedSlotId(availableSlots[0]!.id ?? "");
    } else if (availableSlots.length === 0) {
      setSelectedSlotId("");
    }
  }, [availableSlots, selectedSlotId]);

  const listQuery = useQuery({
    queryKey: ["substitutions"],
    queryFn: () => substitutionsWebApi.list(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      substitutionsWebApi.create({
        timetableSlotId: selectedSlotId,
        date,
        substituteFacultyId,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["substitutions"] });
      setFormError(null);
      setReason("");
      setSubstituteFacultyId("");
      showToast({
        tone: "success",
        title: "Substitute assigned",
        message: `${created.substituteFacultyName} covering ${created.classCode} on ${created.date}.`,
      });
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiHttpError
          ? err.message
          : "Unable to create substitution.",
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => substitutionsWebApi.cancel(id),
    onSuccess: (cancelled) => {
      void queryClient.invalidateQueries({ queryKey: ["substitutions"] });
      setCancelTarget(null);
      setCancelError(null);
      showToast({
        tone: "success",
        title: "Substitution cancelled",
        message: `Cancelled ${cancelled.substituteFacultyName} on ${cancelled.date}.`,
      });
    },
    onError: (err) => {
      setCancelError(
        err instanceof ApiHttpError
          ? err.message
          : "Unable to cancel substitution.",
      );
    },
  });

  return (
    <div data-testid="substitutions-page" className="hc-page">
      <div className="hc-page-head">
        <div>
          <h1 className="hc-title">Faculty Substitutions</h1>
          <p className="hc-subtitle">
            Assign temporary date-specific substitute faculty without altering
            the base timetable.
          </p>
        </div>
      </div>

      <SubstitutionFormCard
        classes={scopedClasses}
        classId={classId}
        onChangeClassId={(id) => {
          setFormError(null);
          setClassId(id);
        }}
        date={date}
        onChangeDate={(d) => {
          setFormError(null);
          setDate(d);
        }}
        calendarDay={matchingCal}
        slots={availableSlots}
        config={ttQuery.data?.config ?? null}
        selectedSlotId={selectedSlotId}
        onChangeSlotId={(id) => {
          setFormError(null);
          setSelectedSlotId(id);
        }}
        facultyUsers={facultyUsers}
        substituteFacultyId={substituteFacultyId}
        onChangeSubstituteFacultyId={(id) => {
          setFormError(null);
          setSubstituteFacultyId(id);
        }}
        reason={reason}
        onChangeReason={setReason}
        isSubmitting={createMutation.isPending}
        error={formError}
        onSubmit={(e) => {
          e.preventDefault();
          setFormError(null);
          createMutation.mutate();
        }}
      />

      <SubstitutionListSection
        substitutions={listQuery.data ?? []}
        isLoading={listQuery.isLoading}
        isError={listQuery.isError}
        errorMsg={
          listQuery.error instanceof ApiHttpError
            ? listQuery.error.message
            : "Check backend connectivity."
        }
        onCancelRequest={(sub) => {
          setCancelError(null);
          setCancelTarget(sub);
        }}
      />

      {cancelTarget ? (
        <ConfirmDialog
          title="Cancel Substitution"
          message={`Cancel substitute ${cancelTarget.substituteFacultyName} for ${cancelTarget.classCode} on ${cancelTarget.date}?`}
          confirmLabel="Cancel Substitution"
          destructive
          isPending={cancelMutation.isPending}
          error={cancelError}
          onConfirm={() => cancelMutation.mutate(cancelTarget.id)}
          onCancel={() => setCancelTarget(null)}
        />
      ) : null}
    </div>
  );
}
