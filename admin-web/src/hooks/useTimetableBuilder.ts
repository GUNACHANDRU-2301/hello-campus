import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { type ApiErrorDetail, ApiHttpError } from "../api/apiClient";
import { adminApi } from "../api/endpoints";
import {
  buildDefaultTimetableConfig,
  extractErrorState,
  invalidateTimetableQueries,
  parseConflictCoords,
} from "../api/timetableDefaults";
import type {
  TimetableBreakDto,
  TimetableConfigDto,
  TimetablePeriodDto,
  TimetableSlotDto,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/ToastProvider";

export function useTimetableBuilder() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const canEditTimetable = Boolean(
    user?.roles.includes("DEPARTMENT_ADMIN") &&
    user.permissions.includes("timetable:manage"),
  );

  const classesQuery = useQuery({
    queryKey: ["classes", "ALL"],
    queryFn: () => adminApi.listClasses(),
  });
  const usersQuery = useQuery({
    queryKey: ["users", "ALL"],
    enabled: canEditTimetable,
    queryFn: () => adminApi.listUsers(),
  });

  const classes = useMemo(() => classesQuery.data ?? [], [classesQuery.data]);
  const facultyUsers = useMemo(
    () => (usersQuery.data ?? []).filter((u) => Boolean(u.faculty)),
    [usersQuery.data],
  );

  const [selectedClassId, setSelectedClassId] = useState("");
  const [academicTerm, setAcademicTerm] = useState("2026-EVEN");
  const [workingSlots, setWorkingSlots] = useState<TimetableSlotDto[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [serverError, setServerError] = useState<{
    readonly message: string;
    readonly details: readonly ApiErrorDetail[];
  } | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedClassId && classes.length > 0)
      setSelectedClassId(classes[0]!.id);
  }, [classes, selectedClassId]);

  const versionsQuery = useQuery({
    queryKey: ["timetable", "versions", selectedClassId],
    enabled: Boolean(selectedClassId),
    queryFn: () => adminApi.listTimetableVersions(selectedClassId),
  });

  useEffect(() => {
    const versions = versionsQuery.data;
    if (!versions || versions.length === 0) return;
    setAcademicTerm((prev) =>
      versions.some((v) => v.academicTerm === prev)
        ? prev
        : versions[0]!.academicTerm,
    );
  }, [versionsQuery.data]);

  const configQuery = useQuery<TimetableConfigDto | null>({
    queryKey: ["timetable", "config", selectedClassId],
    enabled: Boolean(selectedClassId),
    queryFn: async () => {
      try {
        return await adminApi.getTimetableConfig(selectedClassId);
      } catch (err) {
        if (err instanceof ApiHttpError && err.statusCode === 404) return null;
        throw err;
      }
    },
  });

  const draftQuery = useQuery({
    queryKey: ["timetable", "draft", selectedClassId, academicTerm],
    enabled: Boolean(selectedClassId && academicTerm.trim()),
    queryFn: () =>
      adminApi.getTimetableDraft(selectedClassId, academicTerm.trim()),
  });

  const publishedQuery = useQuery({
    queryKey: ["timetable", "published", selectedClassId, academicTerm],
    enabled: Boolean(selectedClassId && academicTerm.trim()),
    queryFn: () =>
      adminApi.getPublishedTimetable(selectedClassId, academicTerm.trim()),
  });

  const auditQuery = useQuery({
    queryKey: ["timetable", "audits", selectedClassId],
    enabled: Boolean(selectedClassId),
    queryFn: () => adminApi.listTimetableAudits(selectedClassId),
  });

  useEffect(() => {
    if (dirty) return;
    if (draftQuery.data) {
      setWorkingSlots([...draftQuery.data.slots]);
      setActiveDraftId(draftQuery.data.id);
    } else if (publishedQuery.data?.timetable) {
      setWorkingSlots([...publishedQuery.data.timetable.slots]);
      setActiveDraftId(null);
    } else {
      setWorkingSlots([]);
      setActiveDraftId(null);
    }
  }, [draftQuery.data, publishedQuery.data, dirty]);

  const saveConfigMutation = useMutation({
    mutationFn: (input: {
      readonly dayOrderCycleLength: number;
      readonly periodsPerDay: number;
      readonly periods: readonly TimetablePeriodDto[];
      readonly breaks: readonly TimetableBreakDto[];
    }) => adminApi.upsertTimetableConfig(selectedClassId, input),
    onMutate: () => {
      setServerError(null);
      setSuccessMsg(null);
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(["timetable", "config", selectedClassId], saved);
      queryClient.setQueryData(
        ["timetable", "config", selectedClassId],
        saved,
      );
      const msg = `TimetableConfig saved (${saved.dayOrderCycleLength} day orders × ${saved.periodsPerDay} periods).`;
      setSuccessMsg(msg);
      showToast({ tone: "success", title: "Config Saved", message: msg });
      void queryClient.invalidateQueries({
        queryKey: ["timetable", "config", selectedClassId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["timetable", "audits", selectedClassId],
      });
    },
    onError: (err) => setServerError(extractErrorState(err)),
  });

  const saveDraftMutation = useMutation({
    mutationFn: () =>
      adminApi.saveTimetableDraft(selectedClassId, {
        academicTerm: academicTerm.trim(),
        slots: workingSlots.map((s) => ({
          dayOrder: s.dayOrder,
          periodNumber: s.periodNumber,
          periodSpan: s.periodSpan,
          slotType: s.slotType,
          courseCode: s.courseCode,
          courseTitle: s.courseTitle,
          room: s.room,
          batchOrSection: s.batchOrSection,
          facultyIds: s.faculty.map((f) => f.facultyId),
        })),
      }),
    onMutate: () => {
      setServerError(null);
      setSuccessMsg(null);
    },
    onSuccess: (saved) => {
      setActiveDraftId(saved.id);
      setWorkingSlots([...saved.slots]);
      setDirty(false);
      const msg = `Draft v${saved.version} saved for ${saved.academicTerm} (${saved.slots.length} slots).`;
      setSuccessMsg(msg);
      showToast({ tone: "success", title: "Draft Saved", message: msg });
      invalidateTimetableQueries(queryClient, selectedClassId, academicTerm);
    },
    onError: (err) => setServerError(extractErrorState(err)),
  });

  const publishMutation = useMutation({
    mutationFn: (id: string) => adminApi.publishTimetable(id),
    onMutate: () => {
      setServerError(null);
      setSuccessMsg(null);
    },
    onSuccess: (published) => {
      setActiveDraftId(null);
      setWorkingSlots([...published.slots]);
      setDirty(false);
      const msg = `Published timetable v${published.version} for ${published.academicTerm}.`;
      setSuccessMsg(msg);
      showToast({
        tone: "success",
        title: "Timetable Published",
        message: msg,
      });
      invalidateTimetableQueries(queryClient, selectedClassId, academicTerm);
    },
    onError: (err) => setServerError(extractErrorState(err)),
  });

  const effectiveConfig = useMemo(
    () => configQuery.data ?? buildDefaultTimetableConfig(selectedClassId),
    [configQuery.data, selectedClassId],
  );
  const conflictCoords = useMemo(
    () => parseConflictCoords(serverError?.details ?? []),
    [serverError],
  );
  const distinctTerms = useMemo(
    () => [...new Set((versionsQuery.data ?? []).map((v) => v.academicTerm))],
    [versionsQuery.data],
  );

  return {
    canEditTimetable,
    classes,
    facultyUsers,
    selectedClassId,
    setSelectedClassId,
    academicTerm,
    setAcademicTerm,
    workingSlots,
    setWorkingSlots,
    activeDraftId,
    dirty,
    setDirty,
    serverError,
    setServerError,
    successMsg,
    setSuccessMsg,
    configQuery,
    draftQuery,
    publishedQuery,
    auditQuery,
    effectiveConfig,
    conflictCoords,
    distinctTerms,
    saveConfigMutation,
    saveDraftMutation,
    publishMutation,
  };
}
