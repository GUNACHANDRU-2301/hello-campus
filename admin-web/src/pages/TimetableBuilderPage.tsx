import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { ApiHttpError, type ApiErrorDetail } from "../api/apiClient";
import { adminApi } from "../api/endpoints";
import type {
  SlotTypeValue,
  TimetableBreakDto,
  TimetableConfigDto,
  TimetablePeriodDto,
  TimetableSlotDto,
} from "../api/types";
import { Banner, StatusPill } from "../components/Feedback";
import { buildDefaultTimetableConfig } from "../api/timetableDefaults";
import { TimetableConfigEditor } from "../components/TimetableConfigEditor";
import { TimetableSlotModal } from "../components/TimetableSlotModal";

function slotTone(
  type: SlotTypeValue,
): "info" | "warning" | "success" | "neutral" | "danger" {
  if (type === "PRACTICAL") return "warning";
  if (type === "PROJECT") return "success";
  if (type === "THEORY") return "info";
  return "neutral";
}

function extractErrorState(err: unknown): {
  readonly message: string;
  readonly details: readonly ApiErrorDetail[];
} {
  if (err instanceof ApiHttpError) {
    return { message: err.message, details: err.details };
  }
  return {
    message: err instanceof Error ? err.message : "Operation failed",
    details: [],
  };
}

function parseConflictCoords(
  details: readonly ApiErrorDetail[],
): ReadonlySet<string> {
  const keys = new Set<string>();
  for (const d of details) {
    const match = d.field?.match(/dayOrder:(\d+),period:(\d+)/);
    if (match) keys.add(`${match[1]}:${match[2]}`);
  }
  return keys;
}

export function TimetableBuilderPage() {
  const queryClient = useQueryClient();

  const classesQuery = useQuery({
    queryKey: ["classes", "ALL"],
    queryFn: () => adminApi.listClasses(),
  });
  const usersQuery = useQuery({
    queryKey: ["users", "ALL"],
    queryFn: () => adminApi.listUsers(),
  });

  const classes = useMemo(() => classesQuery.data ?? [], [classesQuery.data]);
  const facultyUsers = useMemo(
    () => (usersQuery.data ?? []).filter((u) => Boolean(u.faculty)),
    [usersQuery.data],
  );

  const [selectedClassId, setSelectedClassId] = useState("");
  const [academicTerm, setAcademicTerm] = useState("2026-EVEN");
  const [showConfig, setShowConfig] = useState(false);
  const [showAudit, setShowAudit] = useState(false);

  const [workingSlots, setWorkingSlots] = useState<TimetableSlotDto[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [modalTarget, setModalTarget] = useState<{
    readonly dayOrder: number;
    readonly periodNumber: number;
    readonly editing: TimetableSlotDto | null;
  } | null>(null);

  const [serverError, setServerError] = useState<{
    readonly message: string;
    readonly details: readonly ApiErrorDetail[];
  } | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(classes[0]!.id);
    }
  }, [classes, selectedClassId]);

  const versionsQuery = useQuery({
    queryKey: ["timetable", "versions", selectedClassId],
    enabled: Boolean(selectedClassId),
    queryFn: () => adminApi.listTimetableVersions(selectedClassId),
  });

  useEffect(() => {
    const versions = versionsQuery.data;
    if (!versions || versions.length === 0) return;
    setAcademicTerm((prev) => {
      const hasMatch = versions.some((v) => v.academicTerm === prev);
      return hasMatch ? prev : versions[0]!.academicTerm;
    });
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

  const effectiveConfig: TimetableConfigDto = useMemo(
    () => configQuery.data ?? buildDefaultTimetableConfig(selectedClassId),
    [configQuery.data, selectedClassId],
  );

  const conflictCoords = useMemo(
    () => parseConflictCoords(serverError?.details ?? []),
    [serverError],
  );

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
      setSuccessMsg(
        `TimetableConfig saved (${saved.dayOrderCycleLength} day orders × ${saved.periodsPerDay} periods).`,
      );
      setShowConfig(false);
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
      setSuccessMsg(
        `Draft v${saved.version} saved for ${saved.academicTerm} (${saved.slots.length} slots).`,
      );
      void queryClient.invalidateQueries({
        queryKey: ["timetable", "draft", selectedClassId, academicTerm],
      });
      void queryClient.invalidateQueries({
        queryKey: ["timetable", "versions", selectedClassId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["timetable", "audits", selectedClassId],
      });
    },
    onError: (err) => setServerError(extractErrorState(err)),
  });

  const publishMutation = useMutation({
    mutationFn: (timetableId: string) => adminApi.publishTimetable(timetableId),
    onMutate: () => {
      setServerError(null);
      setSuccessMsg(null);
    },
    onSuccess: (published) => {
      setActiveDraftId(null);
      setWorkingSlots([...published.slots]);
      setDirty(false);
      setSuccessMsg(
        `Published timetable v${published.version} for ${published.academicTerm}.`,
      );
      void queryClient.invalidateQueries({
        queryKey: ["timetable", "draft", selectedClassId, academicTerm],
      });
      void queryClient.invalidateQueries({
        queryKey: ["timetable", "published", selectedClassId, academicTerm],
      });
      void queryClient.invalidateQueries({
        queryKey: ["timetable", "versions", selectedClassId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["timetable", "audits", selectedClassId],
      });
    },
    onError: (err) => setServerError(extractErrorState(err)),
  });

  function applySlotToGrid(nextSlot: TimetableSlotDto) {
    setWorkingSlots((prev) => {
      const filtered = prev.filter(
        (s) =>
          !(
            s.dayOrder === nextSlot.dayOrder &&
            s.periodNumber === nextSlot.periodNumber
          ),
      );
      return [...filtered, nextSlot].sort(
        (a, b) => a.dayOrder - b.dayOrder || a.periodNumber - b.periodNumber,
      );
    });
    setDirty(true);
    setSuccessMsg(null);
    setServerError(null);
    setModalTarget(null);
  }

  function removeSlotFromGrid(dayOrder: number, periodNumber: number) {
    setWorkingSlots((prev) =>
      prev.filter(
        (s) => !(s.dayOrder === dayOrder && s.periodNumber === periodNumber),
      ),
    );
    setDirty(true);
    setSuccessMsg(null);
    setModalTarget(null);
  }

  const distinctTerms = useMemo(
    () => [...new Set((versionsQuery.data ?? []).map((v) => v.academicTerm))],
    [versionsQuery.data],
  );

  const selectedClass = classes.find((c) => c.id === selectedClassId);
  const days = Array.from(
    { length: effectiveConfig.dayOrderCycleLength },
    (_, i) => i + 1,
  );
  const periods = effectiveConfig.periods;

  return (
    <div
      style={{ display: "flex", flexDirection: "column", gap: 18 }}
      data-testid="timetable-builder-page"
    >
      <div className="hc-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 18 }}>
              HOD Timetable Builder{" "}
              {selectedClass ? `· ${selectedClass.code}` : ""}
            </h2>
            <div style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}>
              Select a scoped class and academic term, configure period windows,
              build multi-period spans, save draft, and publish.
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="toggle-config-btn"
              onClick={() => setShowConfig((v) => !v)}
            >
              {showConfig ? "Hide Config" : "Edit TimetableConfig"}
            </button>
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="toggle-audit-btn"
              onClick={() => setShowAudit((v) => !v)}
            >
              {showAudit ? "Hide Audit" : "Audit History"}
            </button>
          </div>
        </div>

        <div className="hc-grid-2">
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Class Section</span>
            <select
              className="hc-select"
              data-testid="tt-class-select"
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setDirty(false);
                setServerError(null);
                setSuccessMsg(null);
              }}
            >
              {classes.length === 0 ? (
                <option value="">No scoped classes available</option>
              ) : null}
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name} ({c.departmentCode})
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Academic Term</span>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                className="hc-input"
                data-testid="tt-term-input"
                value={academicTerm}
                placeholder="2026-EVEN"
                onChange={(e) => {
                  setAcademicTerm(e.target.value);
                  setDirty(false);
                  setServerError(null);
                }}
              />
              {distinctTerms.length > 0 ? (
                <select
                  className="hc-select"
                  aria-label="Existing terms"
                  data-testid="tt-term-select"
                  value={
                    distinctTerms.includes(academicTerm) ? academicTerm : ""
                  }
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setAcademicTerm(e.target.value);
                    setDirty(false);
                    setServerError(null);
                  }}
                >
                  <option value="">Pick saved term...</option>
                  {distinctTerms.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
          </label>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginTop: 14,
            paddingTop: 14,
            borderTop: "1px solid var(--hc-border)",
          }}
        >
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <StatusPill
              label={configQuery.data ? "Config Saved" : "Config Not Saved Yet"}
              tone={configQuery.data ? "success" : "warning"}
            />
            {activeDraftId ? (
              <StatusPill
                label={`Draft v${draftQuery.data?.version ?? "?"}`}
                tone="info"
              />
            ) : null}
            {publishedQuery.data?.timetable ? (
              <StatusPill
                label={`Published v${publishedQuery.data.timetable.version}`}
                tone="success"
              />
            ) : null}
            {dirty ? (
              <StatusPill label="Unsaved Grid Edits" tone="warning" />
            ) : null}
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="save-draft-btn"
              disabled={
                !selectedClassId ||
                !academicTerm.trim() ||
                workingSlots.length === 0 ||
                saveDraftMutation.isPending
              }
              onClick={() => saveDraftMutation.mutate()}
            >
              {saveDraftMutation.isPending ? "Saving Draft..." : "Save Draft"}
            </button>
            <button
              type="button"
              className="hc-btn hc-btn-primary"
              data-testid="publish-timetable-btn"
              disabled={!activeDraftId || dirty || publishMutation.isPending}
              onClick={() => {
                if (activeDraftId) publishMutation.mutate(activeDraftId);
              }}
            >
              {publishMutation.isPending
                ? "Publishing..."
                : "Publish Timetable"}
            </button>
          </div>
        </div>
      </div>

      {!configQuery.data && !configQuery.isLoading && selectedClassId ? (
        <Banner
          tone="warning"
          title="Configure TimetableConfig First"
          message="This class has no saved TimetableConfig yet. Open Edit TimetableConfig above and save periods & cycle length before saving a draft."
          testId="tt-missing-config-banner"
        />
      ) : null}

      {serverError ? (
        <div
          className="hc-banner"
          data-testid="timetable-conflict-banner"
          role="alert"
          style={{
            backgroundColor: "var(--hc-danger-bg)",
            color: "var(--hc-danger-fg)",
            borderColor: "var(--hc-danger-border)",
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            {serverError.message}
          </div>
          {serverError.details.length > 0 ? (
            <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
              {serverError.details.map((d, idx) => (
                <li key={`${d.field ?? "err"}-${idx}`}>{d.message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {successMsg ? (
        <Banner
          tone="success"
          title="Confirmed"
          message={successMsg}
          testId="timetable-success-banner"
        />
      ) : null}

      {showConfig ? (
        <TimetableConfigEditor
          initialConfig={effectiveConfig}
          saving={saveConfigMutation.isPending}
          onSave={(cfg) => saveConfigMutation.mutate(cfg)}
        />
      ) : null}

      <div className="hc-card">
        <div style={{ fontWeight: 700, marginBottom: 10, fontSize: 15 }}>
          Day Order × Period Grid ({workingSlots.length} slot
          {workingSlots.length === 1 ? "" : "s"})
        </div>
        <div className="hc-table-wrap">
          <table className="hc-tt-table" data-testid="timetable-grid">
            <thead>
              <tr>
                <th className="hc-tt-th" style={{ width: 92 }}>
                  Day / Period
                </th>
                {periods.map((p) => {
                  const breakAfter = effectiveConfig.breaks.filter(
                    (b) => b.afterPeriod === p.periodNumber,
                  );
                  return (
                    <th
                      key={p.periodNumber}
                      className="hc-tt-th"
                      style={
                        breakAfter.length > 0
                          ? { borderRight: "3px dashed var(--hc-accent-text)" }
                          : undefined
                      }
                    >
                      <div>P{p.periodNumber}</div>
                      <div
                        style={{
                          fontWeight: 500,
                          color: "var(--hc-text-secondary)",
                        }}
                      >
                        {p.startTime}-{p.endTime}
                      </div>
                      {breakAfter.map((b, idx) => (
                        <div
                          key={`${b.label}-${idx}`}
                          style={{
                            marginTop: 4,
                            fontSize: 10,
                            color: "var(--hc-accent-text)",
                            fontWeight: 700,
                          }}
                        >
                          After P{p.periodNumber}: {b.label} ({b.startTime}-
                          {b.endTime})
                        </div>
                      ))}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {days.map((dayOrder) => {
                const daySlots = workingSlots.filter(
                  (s) => s.dayOrder === dayOrder,
                );
                const cells: React.ReactNode[] = [];
                let pNum = 1;
                while (pNum <= periods.length) {
                  const slot = daySlots.find((s) => s.periodNumber === pNum);
                  if (slot) {
                    const hasConflict = conflictCoords.has(
                      `${dayOrder}:${slot.periodNumber}`,
                    );
                    cells.push(
                      <td
                        key={`d${dayOrder}-p${pNum}`}
                        colSpan={slot.periodSpan}
                        className={`hc-tt-cell${hasConflict ? " hc-tt-cell-conflict" : ""}`}
                        data-testid={`grid-slot-d${dayOrder}-p${pNum}`}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 4,
                            marginBottom: 4,
                          }}
                        >
                          <StatusPill
                            label={
                              slot.periodSpan > 1
                                ? `${slot.slotType} ×${slot.periodSpan}`
                                : slot.slotType
                            }
                            tone={slotTone(slot.slotType)}
                          />
                          <button
                            type="button"
                            className="hc-btn hc-btn-ghost"
                            style={{ padding: "2px 8px", fontSize: 11 }}
                            data-testid={`edit-slot-d${dayOrder}-p${pNum}`}
                            onClick={() =>
                              setModalTarget({
                                dayOrder,
                                periodNumber: slot.periodNumber,
                                editing: slot,
                              })
                            }
                          >
                            Edit
                          </button>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>
                          {slot.courseCode}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--hc-text-secondary)",
                            marginBottom: 4,
                          }}
                        >
                          {slot.courseTitle}
                        </div>
                        <div style={{ fontSize: 11 }}>
                          Room {slot.room}
                          {slot.batchOrSection
                            ? ` · ${slot.batchOrSection}`
                            : ""}
                        </div>
                        {slot.faculty.length > 0 ? (
                          <div
                            style={{
                              marginTop: 4,
                              display: "flex",
                              flexWrap: "wrap",
                              gap: 4,
                            }}
                          >
                            {slot.faculty.map((f) => (
                              <span
                                key={f.facultyId}
                                className="hc-badge"
                                style={{
                                  fontSize: 11,
                                  background: "var(--hc-surface-muted)",
                                  borderColor: "var(--hc-border)",
                                }}
                              >
                                {f.initials}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </td>,
                    );
                    pNum += slot.periodSpan;
                  } else {
                    const currentPeriod = pNum;
                    cells.push(
                      <td
                        key={`d${dayOrder}-p${currentPeriod}`}
                        className="hc-tt-cell"
                        style={{ verticalAlign: "middle", textAlign: "center" }}
                      >
                        <button
                          type="button"
                          className="hc-btn hc-btn-ghost"
                          style={{ fontSize: 12, padding: "6px 10px" }}
                          data-testid={`add-slot-d${dayOrder}-p${currentPeriod}`}
                          onClick={() =>
                            setModalTarget({
                              dayOrder,
                              periodNumber: currentPeriod,
                              editing: null,
                            })
                          }
                        >
                          + Add
                        </button>
                      </td>,
                    );
                    pNum += 1;
                  }
                }
                return (
                  <tr key={dayOrder}>
                    <td className="hc-tt-day">Day {dayOrder}</td>
                    {cells}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showAudit ? (
        <div className="hc-card" data-testid="timetable-audit-panel">
          <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>
            Timetable Audit History
          </h3>
          {(auditQuery.data ?? []).length === 0 ? (
            <div style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}>
              No audit entries recorded for this class yet.
            </div>
          ) : (
            <div className="hc-table-wrap">
              <table className="hc-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Action</th>
                    <th>Actor</th>
                    <th>Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {(auditQuery.data ?? []).map((a) => (
                    <tr key={a.id}>
                      <td style={{ whiteSpace: "nowrap", fontSize: 12 }}>
                        {new Date(a.createdAt).toLocaleString()}
                      </td>
                      <td>
                        <StatusPill label={a.action} tone="info" />
                      </td>
                      <td>{a.actorName ?? a.actorUserId ?? "System"}</td>
                      <td>{a.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {modalTarget ? (
        <TimetableSlotModal
          config={effectiveConfig}
          existingSlots={workingSlots}
          editingSlot={modalTarget.editing}
          facultyUsers={facultyUsers}
          initialDayOrder={modalTarget.dayOrder}
          initialPeriodNumber={modalTarget.periodNumber}
          onSave={applySlotToGrid}
          onDelete={
            modalTarget.editing
              ? () =>
                  removeSlotFromGrid(
                    modalTarget.editing!.dayOrder,
                    modalTarget.editing!.periodNumber,
                  )
              : undefined
          }
          onClose={() => setModalTarget(null)}
        />
      ) : null}
    </div>
  );
}
