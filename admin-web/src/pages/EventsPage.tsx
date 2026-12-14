import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { ApiHttpError } from "../api/apiClient";
import { adminApi } from "../api/endpoints";
import type {
  CreateEventWebPayload,
  EventAttachmentDto,
  EventCategory,
  EventDto,
  EventListViewFilter,
  EventWorkflowStatus,
  PostponeEventWebPayload,
  UpdateEventWebPayload,
} from "../api/eventTypes";
import { EVENT_CATEGORIES, eventsWebApi } from "../api/eventsEndpoints";
import { useAuth } from "../auth/AuthContext";
import {
  canAccessEventsSection,
  getHodDepartmentIds,
  isCampusWideAdmin,
} from "../auth/roleUtils";
import { ConfirmDialog } from "../components/ConfirmDialog";
import {
  EventPostponeModal,
  EventReasonModal,
} from "../components/EventActionModals";
import { EventDetailsModal } from "../components/EventDetailsModal";
import { EventFormModal } from "../components/EventFormModal";
import { EventsResponsiveList } from "../components/EventRowActions";
import { EventStatsStrip } from "../components/EventStatsStrip";
import { Banner, SkeletonBlock } from "../components/Feedback";
import { useToast } from "../components/ToastProvider";

type EventsTabKey = "all" | "today" | "upcoming" | "past" | "pending";

export function EventsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const authorized = canAccessEventsSection(user);
  const campusAdmin = isCampusWideAdmin(user);
  const hodDeptIds = useMemo(
    () => (user ? getHodDepartmentIds(user) : []),
    [user],
  );
  const canCreate = Boolean(
    campusAdmin ||
      user?.permissions.includes("event:manage_department") ||
      user?.permissions.includes("event:manage_college") ||
      user?.permissions.includes("event:submit"),
  );
  const hasApprovePerm = Boolean(user?.permissions.includes("event:approve"));

  const [tab, setTab] = useState<EventsTabKey>("all");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<EventCategory | "">("");
  const [statusFilter, setStatusFilter] = useState<EventWorkflowStatus | "">("");
  const [deptFilter, setDeptFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  const [formState, setFormState] = useState<
    | { readonly kind: "closed" }
    | { readonly kind: "create" }
    | { readonly kind: "edit"; readonly event: EventDto }
  >({ kind: "closed" });
  const [detailEvent, setDetailEvent] = useState<EventDto | null>(null);
  const [reasonModal, setReasonModal] = useState<
    | { readonly mode: "reject" | "cancel"; readonly event: EventDto }
    | null
  >(null);
  const [postponeTarget, setPostponeTarget] = useState<EventDto | null>(null);
  const [confirmState, setConfirmState] = useState<{
    readonly kind: "approve" | "publish" | "delete";
    readonly event: EventDto;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(
    null,
  );

  const listFilter: EventListViewFilter =
    tab === "pending" ? "all" : tab;
  const effectiveStatus: EventWorkflowStatus | undefined =
    tab === "pending"
      ? "pending_approval"
      : statusFilter || undefined;

  const eventsQuery = useQuery({
    queryKey: [
      "events",
      "list",
      listFilter,
      dateFilter,
      categoryFilter,
      deptFilter,
      effectiveStatus ?? "",
      search,
    ],
    enabled: authorized,
    queryFn: () =>
      eventsWebApi.list({
        filter: listFilter,
        ...(dateFilter ? { date: dateFilter } : {}),
        ...(categoryFilter ? { category: categoryFilter } : {}),
        ...(deptFilter ? { departmentId: deptFilter } : {}),
        ...(effectiveStatus ? { workflowStatus: effectiveStatus } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
  });

  const statsEventsQuery = useQuery({
    queryKey: ["events", "stats-all"],
    enabled: authorized,
    queryFn: () => eventsWebApi.list({ filter: "all" }),
  });

  const todayEventsQuery = useQuery({
    queryKey: ["events", "today"],
    enabled: authorized,
    queryFn: () => eventsWebApi.today(),
  });

  const departmentsQuery = useQuery({
    queryKey: ["departments"],
    enabled: authorized,
    queryFn: adminApi.listDepartments,
  });

  const classesQuery = useQuery({
    queryKey: ["classes"],
    enabled: authorized,
    queryFn: () => adminApi.listClasses(),
  });

  const scopedDepartments = useMemo(() => {
    const all = departmentsQuery.data ?? [];
    return campusAdmin
      ? all
      : all.filter((d) => hodDeptIds.includes(d.id));
  }, [campusAdmin, departmentsQuery.data, hodDeptIds]);

  const classDeptMap = useMemo(
    () => new Map((classesQuery.data ?? []).map((c) => [c.id, c.departmentId])),
    [classesQuery.data],
  );

  const invalidateAllEvents = () => {
    void queryClient.invalidateQueries({ queryKey: ["events"] });
  };

  const handleLifecycleError = (
    err: unknown,
    fallbackMsg: string,
    setBanner: (m: string) => void,
  ) => {
    if (err instanceof ApiHttpError && err.statusCode === 409) {
      invalidateAllEvents();
      setBanner(
        `${err.message} Event data has been refreshed to reflect the latest state.`,
      );
      showToast({
        tone: "danger",
        title: "Conflict — state refreshed",
        message: err.message,
      });
      return;
    }
    setBanner(err instanceof ApiHttpError ? err.message : fallbackMsg);
  };

  const createMutation = useMutation({
    mutationFn: (payload: CreateEventWebPayload) =>
      eventsWebApi.create(payload, setUploadProgress),
    onSuccess: (created) => {
      invalidateAllEvents();
      setFormState({ kind: "closed" });
      setFormError(null);
      setUploadProgress(null);
      showToast({
        tone: "success",
        title:
          created.workflowStatus === "published"
            ? "Event published"
            : "Draft saved",
        message: `"${created.title}" is now saved.`,
      });
    },
    onError: (err) => {
      setUploadProgress(null);
      handleLifecycleError(err, "Unable to save event.", setFormError);
    },
  });

  const updateMutation = useMutation({
    mutationFn: (input: {
      readonly id: string;
      readonly payload: UpdateEventWebPayload;
    }) => eventsWebApi.update(input.id, input.payload, setUploadProgress),
    onSuccess: (updated) => {
      invalidateAllEvents();
      setFormState({ kind: "closed" });
      setDetailEvent((cur) => (cur?.id === updated.id ? updated : cur));
      setFormError(null);
      setUploadProgress(null);
      showToast({
        tone: "success",
        title: "Event updated",
        message: `"${updated.title}" changes saved.`,
      });
    },
    onError: (err) => {
      setUploadProgress(null);
      handleLifecycleError(err, "Unable to update event.", setFormError);
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async (target: {
      readonly kind: "approve" | "publish" | "delete";
      readonly event: EventDto;
    }) => {
      if (target.kind === "approve") return eventsWebApi.approve(target.event.id);
      if (target.kind === "publish") return eventsWebApi.publish(target.event.id);
      await eventsWebApi.softDelete(target.event.id);
      return null;
    },
    onSuccess: (updated, target) => {
      invalidateAllEvents();
      setConfirmState(null);
      setActionError(null);
      if (updated) {
        setDetailEvent((cur) => (cur?.id === updated.id ? updated : cur));
      } else {
        setDetailEvent((cur) => (cur?.id === target.event.id ? null : cur));
      }
      showToast({
        tone: "success",
        title:
          target.kind === "approve"
            ? "Event approved & published"
            : target.kind === "publish"
              ? "Event published"
              : "Event deleted",
        message: `"${target.event.title}" updated.`,
      });
    },
    onError: (err) => {
      handleLifecycleError(err, "Unable to complete action.", setActionError);
    },
  });

  const reasonMutation = useMutation({
    mutationFn: (input: {
      readonly mode: "reject" | "cancel";
      readonly id: string;
      readonly reason: string;
    }) =>
      input.mode === "reject"
        ? eventsWebApi.reject(input.id, input.reason)
        : eventsWebApi.cancel(input.id, input.reason),
    onSuccess: (updated, vars) => {
      invalidateAllEvents();
      setReasonModal(null);
      setActionError(null);
      setDetailEvent((cur) => (cur?.id === updated.id ? updated : cur));
      showToast({
        tone: "success",
        title: vars.mode === "reject" ? "Submission rejected" : "Event cancelled",
        message: `"${updated.title}" updated.`,
      });
    },
    onError: (err) => {
      handleLifecycleError(err, "Unable to update event status.", setActionError);
    },
  });

  const postponeMutation = useMutation({
    mutationFn: (input: {
      readonly id: string;
      readonly payload: PostponeEventWebPayload;
    }) => eventsWebApi.postpone(input.id, input.payload),
    onSuccess: (updated) => {
      invalidateAllEvents();
      setPostponeTarget(null);
      setActionError(null);
      setDetailEvent((cur) => (cur?.id === updated.id ? updated : cur));
      showToast({
        tone: "success",
        title: "Event postponed",
        message: `"${updated.title}" rescheduled and audience notified.`,
      });
    },
    onError: (err) => {
      handleLifecycleError(err, "Unable to postpone event.", setActionError);
    },
  });

  const handleDownloadAttachment = async (att: EventAttachmentDto) => {
    try {
      setDownloadingFileId(att.fileId);
      const blob = await eventsWebApi.downloadFileBlob(att.downloadUrl);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = att.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast({
        tone: "danger",
        title: "Download failed",
        message:
          err instanceof ApiHttpError
            ? err.message
            : "Could not download event attachment.",
      });
    } finally {
      setDownloadingFileId(null);
    }
  };

  if (!authorized) {
    return (
      <div className="hc-page" data-testid="events-unauthorized">
        <Banner
          tone="danger"
          title="Access restricted"
          message="Your account lacks Campus Events permissions."
        />
      </div>
    );
  }

  const allStatsEvents = statsEventsQuery.data ?? eventsQuery.data ?? [];
  const todayStatsEvents = todayEventsQuery.data ?? [];
  const pendingCount = allStatsEvents.filter(
    (e) => e.workflowStatus === "pending_approval",
  ).length;
  const rows = eventsQuery.data ?? [];

  const canManageEvent = (ev: EventDto): boolean => {
    if (campusAdmin) return true;
    if (!user?.permissions.includes("event:manage_department")) return false;
    if (ev.visibility === "college") return false;
    if (ev.visibility === "department") {
      return Boolean(ev.targetDepartmentId && hodDeptIds.includes(ev.targetDepartmentId));
    }
    if (ev.targetClassIds.length > 0) {
      return ev.targetClassIds.every((cid) => {
        const deptId = classDeptMap.get(cid);
        return Boolean(deptId && hodDeptIds.includes(deptId));
      });
    }
    return Boolean(
      ev.organizingDepartmentId && hodDeptIds.includes(ev.organizingDepartmentId),
    );
  };

  const canApproveEvent = (ev: EventDto): boolean =>
    hasApprovePerm && canManageEvent(ev);

  const views: readonly { readonly key: EventsTabKey; readonly label: string }[] = [
    { key: "all", label: "All Events" },
    { key: "today", label: "Today" },
    { key: "upcoming", label: "Upcoming" },
    { key: "past", label: "Past" },
    {
      key: "pending",
      label: `Pending Approvals${pendingCount > 0 ? ` (${pendingCount})` : ""}`,
    },
  ];

  return (
    <div data-testid="events-page" className="hc-page">
      <div className="hc-page-head">
        <div>
          <h1 className="hc-title">Campus Events</h1>
          <p className="hc-subtitle">
            {campusAdmin
              ? "Manage college-wide, department, and class events, approvals, and schedules."
              : "Review faculty submissions and manage events within your department."}
          </p>
        </div>
        {canCreate ? (
          <button
            type="button"
            className="hc-btn hc-btn-primary"
            data-testid="events-open-create-btn"
            onClick={() => {
              setFormError(null);
              setUploadProgress(null);
              setFormState({ kind: "create" });
            }}
          >
            + Create Event
          </button>
        ) : null}
      </div>

      <EventStatsStrip
        allEvents={allStatsEvents}
        todayEvents={todayStatsEvents}
        isLoading={statsEventsQuery.isLoading || todayEventsQuery.isLoading}
      />

      <div
        style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
        role="tablist"
        aria-label="Event views"
      >
        {views.map((v) => (
          <button
            key={v.key}
            type="button"
            role="tab"
            aria-selected={tab === v.key}
            data-testid={`events-tab-${v.key}`}
            className={`hc-btn ${tab === v.key ? "hc-btn-primary" : "hc-btn-secondary"}`}
            style={{ padding: "8px 14px", fontSize: 13 }}
            onClick={() => setTab(v.key)}
          >
            {v.label}
          </button>
        ))}
      </div>

      <div
        className="hc-card"
        style={{
          padding: 14,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 10,
          alignItems: "end",
        }}
      >
        <label style={{ fontSize: 12, fontWeight: 600 }}>
          Search
          <input
            type="search"
            className="hc-input"
            data-testid="events-search-input"
            placeholder="Title or venue..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ marginTop: 4 }}
          />
        </label>

        <label style={{ fontSize: 12, fontWeight: 600 }}>
          Category
          <select
            className="hc-select"
            data-testid="events-filter-category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as EventCategory | "")}
            style={{ marginTop: 4 }}
          >
            <option value="">All Categories</option>
            {EVENT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        {tab !== "pending" ? (
          <label style={{ fontSize: 12, fontWeight: 600 }}>
            Workflow Status
            <select
              className="hc-select"
              data-testid="events-filter-status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as EventWorkflowStatus | "")
              }
              style={{ marginTop: 4 }}
            >
              <option value="">All Statuses</option>
              <option value="published">Published</option>
              <option value="pending_approval">Pending Approval</option>
              <option value="draft">Draft</option>
              <option value="postponed">Postponed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
        ) : null}

        <label style={{ fontSize: 12, fontWeight: 600 }}>
          Department
          <select
            className="hc-select"
            data-testid="events-filter-department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            style={{ marginTop: 4 }}
          >
            <option value="">All Authorized Departments</option>
            {scopedDepartments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} · {d.name}
              </option>
            ))}
          </select>
        </label>

        <label style={{ fontSize: 12, fontWeight: 600 }}>
          Date (IST)
          <input
            type="date"
            className="hc-input"
            data-testid="events-filter-date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            style={{ marginTop: 4 }}
          />
        </label>
      </div>

      {eventsQuery.isError ? (
        <Banner
          tone="danger"
          title="Unable to load campus events"
          message={
            eventsQuery.error instanceof Error
              ? eventsQuery.error.message
              : "Unexpected error loading events."
          }
          testId="events-list-error"
        />
      ) : eventsQuery.isLoading ? (
        <div className="hc-card hc-form" data-testid="events-loading">
          <SkeletonBlock height={28} />
          <SkeletonBlock height={28} />
          <SkeletonBlock height={28} />
        </div>
      ) : rows.length === 0 ? (
        <div
          className="hc-card"
          data-testid="events-empty"
          style={{ textAlign: "center", padding: "32px 16px" }}
        >
          <div style={{ fontWeight: 700, fontSize: 16 }}>No events found</div>
          <div
            style={{
              fontSize: 13,
              color: "var(--hc-text-secondary)",
              marginTop: 4,
            }}
          >
            {tab === "pending"
              ? "No faculty event submissions are currently awaiting approval."
              : "No events match the active filters."}
          </div>
        </div>
      ) : (
        <EventsResponsiveList
          events={rows}
          canManageEvent={canManageEvent}
          canApproveEvent={canApproveEvent}
          onView={(ev) => setDetailEvent(ev)}
          onEdit={(ev) => {
            setFormError(null);
            setUploadProgress(null);
            setFormState({ kind: "edit", event: ev });
          }}
          onApprove={(ev) => {
            setActionError(null);
            setConfirmState({ kind: "approve", event: ev });
          }}
          onReject={(ev) => {
            setActionError(null);
            setReasonModal({ mode: "reject", event: ev });
          }}
          onPublish={(ev) => {
            setActionError(null);
            setConfirmState({ kind: "publish", event: ev });
          }}
          onPostpone={(ev) => {
            setActionError(null);
            setPostponeTarget(ev);
          }}
          onCancel={(ev) => {
            setActionError(null);
            setReasonModal({ mode: "cancel", event: ev });
          }}
          onDelete={(ev) => {
            setActionError(null);
            setConfirmState({ kind: "delete", event: ev });
          }}
        />
      )}

      {formState.kind !== "closed" ? (
        <EventFormModal
          mode={formState.kind}
          initial={formState.kind === "edit" ? formState.event : null}
          campusAdmin={campusAdmin}
          hodDepartmentIds={hodDeptIds}
          departments={departmentsQuery.data ?? []}
          classes={classesQuery.data ?? []}
          isPending={createMutation.isPending || updateMutation.isPending}
          uploadProgress={uploadProgress}
          apiError={formError}
          onSubmitCreate={(p) => createMutation.mutate(p)}
          onSubmitEdit={(id, p) => updateMutation.mutate({ id, payload: p })}
          onClose={() => setFormState({ kind: "closed" })}
        />
      ) : null}

      {detailEvent ? (
        <EventDetailsModal
          event={detailEvent}
          downloadingFileId={downloadingFileId}
          onDownloadAttachment={(att) => void handleDownloadAttachment(att)}
          onClose={() => setDetailEvent(null)}
        />
      ) : null}

      {reasonModal ? (
        <EventReasonModal
          mode={reasonModal.mode}
          event={reasonModal.event}
          isPending={reasonMutation.isPending}
          apiError={actionError}
          onSubmit={(reason) =>
            reasonMutation.mutate({
              mode: reasonModal.mode,
              id: reasonModal.event.id,
              reason,
            })
          }
          onClose={() => setReasonModal(null)}
        />
      ) : null}

      {postponeTarget ? (
        <EventPostponeModal
          event={postponeTarget}
          isPending={postponeMutation.isPending}
          apiError={actionError}
          onSubmit={(payload) =>
            postponeMutation.mutate({ id: postponeTarget.id, payload })
          }
          onClose={() => setPostponeTarget(null)}
        />
      ) : null}

      {confirmState ? (
        <ConfirmDialog
          title={
            confirmState.kind === "approve"
              ? "Approve & Publish Event"
              : confirmState.kind === "publish"
                ? "Publish Event"
                : "Delete Event"
          }
          message={
            confirmState.kind === "approve"
              ? `Approve and publish "${confirmState.event.title}" to its target audience?`
              : confirmState.kind === "publish"
                ? `Publish "${confirmState.event.title}" and notify the target audience?`
                : `Soft-delete "${confirmState.event.title}"? Uploaded files will no longer be accessible.`
          }
          confirmLabel={
            confirmState.kind === "approve"
              ? "Approve & Publish"
              : confirmState.kind === "publish"
                ? "Publish"
                : "Delete Event"
          }
          destructive={confirmState.kind === "delete"}
          isPending={confirmMutation.isPending}
          error={actionError}
          onConfirm={() => confirmMutation.mutate(confirmState)}
          onCancel={() => setConfirmState(null)}
        />
      ) : null}
    </div>
  );
}
