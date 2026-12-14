import {
  CheckCircle2,
  Clock3,
  Eye,
  Pencil,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";

import type { EventDto, EventLiveStatus } from "../api/eventTypes";
import { formatIstEventDateTime } from "../api/eventsEndpoints";
import { StatusPill } from "./Feedback";

function resolveEventStatusTone(
  liveStatus: EventLiveStatus,
): "success" | "warning" | "danger" | "info" | "neutral" {
  if (liveStatus === "HAPPENING_NOW") return "success";
  if (liveStatus === "UPCOMING") return "info";
  if (liveStatus === "PENDING_APPROVAL" || liveStatus === "POSTPONED") {
    return "warning";
  }
  if (liveStatus === "CANCELLED") return "danger";
  return "neutral";
}

export function EventCardOrRowActions({
  event,
  canManage,
  canApprove,
  onView,
  onEdit,
  onApprove,
  onReject,
  onPublish,
  onPostpone,
  onCancel,
  onDelete,
}: {
  readonly event: EventDto;
  readonly canManage: boolean;
  readonly canApprove: boolean;
  readonly onView: (ev: EventDto) => void;
  readonly onEdit: (ev: EventDto) => void;
  readonly onApprove: (ev: EventDto) => void;
  readonly onReject: (ev: EventDto) => void;
  readonly onPublish: (ev: EventDto) => void;
  readonly onPostpone: (ev: EventDto) => void;
  readonly onCancel: (ev: EventDto) => void;
  readonly onDelete: (ev: EventDto) => void;
}) {
  const wf = event.workflowStatus;
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      <button
        type="button"
        className="hc-btn hc-btn-ghost"
        style={{ padding: "5px 10px", fontSize: 12 }}
        data-testid={`event-view-${event.id}`}
        onClick={() => onView(event)}
      >
        <Eye size={13} /> Details
      </button>

      {canManage && wf !== "cancelled" ? (
        <button
          type="button"
          className="hc-btn hc-btn-ghost"
          style={{ padding: "5px 10px", fontSize: 12 }}
          data-testid={`event-edit-${event.id}`}
          onClick={() => onEdit(event)}
        >
          <Pencil size={13} /> Edit
        </button>
      ) : null}

      {canApprove && wf === "pending_approval" ? (
        <>
          <button
            type="button"
            className="hc-btn hc-btn-primary"
            style={{ padding: "5px 10px", fontSize: 12 }}
            data-testid={`event-approve-${event.id}`}
            onClick={() => onApprove(event)}
          >
            <CheckCircle2 size={13} /> Approve &amp; Publish
          </button>
          <button
            type="button"
            className="hc-btn hc-btn-danger"
            style={{ padding: "5px 10px", fontSize: 12 }}
            data-testid={`event-reject-${event.id}`}
            onClick={() => onReject(event)}
          >
            <XCircle size={13} /> Reject
          </button>
        </>
      ) : null}

      {canManage && (wf === "draft" || wf === "postponed") ? (
        <button
          type="button"
          className="hc-btn hc-btn-primary"
          style={{ padding: "5px 10px", fontSize: 12 }}
          data-testid={`event-publish-${event.id}`}
          onClick={() => onPublish(event)}
        >
          <Send size={13} /> {wf === "postponed" ? "Republish" : "Publish"}
        </button>
      ) : null}

      {canManage && (wf === "published" || wf === "postponed") ? (
        <>
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            style={{ padding: "5px 10px", fontSize: 12 }}
            data-testid={`event-postpone-${event.id}`}
            onClick={() => onPostpone(event)}
          >
            <Clock3 size={13} /> Postpone
          </button>
          <button
            type="button"
            className="hc-btn hc-btn-danger"
            style={{ padding: "5px 10px", fontSize: 12 }}
            data-testid={`event-cancel-${event.id}`}
            onClick={() => onCancel(event)}
          >
            <XCircle size={13} /> Cancel
          </button>
        </>
      ) : null}

      {canManage ? (
        <button
          type="button"
          className="hc-btn hc-btn-ghost"
          style={{ padding: "5px 10px", fontSize: 12 }}
          data-testid={`event-delete-${event.id}`}
          onClick={() => onDelete(event)}
        >
          <Trash2 size={13} /> Delete
        </button>
      ) : null}
    </div>
  );
}

export function EventsResponsiveList({
  events,
  pageSize = 10,
  canManageEvent,
  canApproveEvent,
  onView,
  onEdit,
  onApprove,
  onReject,
  onPublish,
  onPostpone,
  onCancel,
  onDelete,
}: {
  readonly events: readonly EventDto[];
  readonly pageSize?: number;
  readonly canManageEvent: (ev: EventDto) => boolean;
  readonly canApproveEvent: (ev: EventDto) => boolean;
  readonly onView: (ev: EventDto) => void;
  readonly onEdit: (ev: EventDto) => void;
  readonly onApprove: (ev: EventDto) => void;
  readonly onReject: (ev: EventDto) => void;
  readonly onPublish: (ev: EventDto) => void;
  readonly onPostpone: (ev: EventDto) => void;
  readonly onCancel: (ev: EventDto) => void;
  readonly onDelete: (ev: EventDto) => void;
}) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(events.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedEvents = useMemo(
    () => events.slice((safePage - 1) * pageSize, safePage * pageSize),
    [events, pageSize, safePage],
  );

  return (
    <div
      data-testid="events-list-container"
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
    >
      {pagedEvents.map((ev) => (
        <article
          key={ev.id}
          className="hc-card"
          data-testid={`event-item-${ev.id}`}
          style={{ display: "flex", flexDirection: "column", gap: 10 }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <StatusPill label={ev.liveStatus} tone={resolveEventStatusTone(ev.liveStatus)} />
              <StatusPill label={ev.category.toUpperCase()} tone="neutral" />
              <StatusPill
                label={
                  ev.visibility === "college"
                    ? "College-wide"
                    : ev.visibility === "department"
                      ? `Dept · ${ev.targetDepartmentName ?? "Department"}`
                      : `Classes (${ev.targetClassIds.length})`
                }
                tone="info"
              />
              {ev.isAllDay ? <StatusPill label="All Day" tone="neutral" /> : null}
              {ev.isMultiDay ? <StatusPill label="Multi-day" tone="neutral" /> : null}
            </div>

            <EventCardOrRowActions
              event={ev}
              canManage={canManageEvent(ev)}
              canApprove={canApproveEvent(ev)}
              onView={onView}
              onEdit={onEdit}
              onApprove={onApprove}
              onReject={onReject}
              onPublish={onPublish}
              onPostpone={onPostpone}
              onCancel={onCancel}
              onDelete={onDelete}
            />
          </div>

          <div>
            <h3 style={{ margin: "0 0 4px 0", fontSize: 16 }}>{ev.title}</h3>
            <p
              style={{
                margin: 0,
                fontSize: 13,
                color: "var(--hc-text-secondary)",
              }}
            >
              {ev.venue} · {formatIstEventDateTime(ev.startsAtIso)} →{" "}
              {formatIstEventDateTime(ev.endsAtIso)}
            </p>
            {ev.statusReason ? (
              <div
                style={{
                  marginTop: 6,
                  fontSize: 12,
                  color: "var(--hc-warning-fg)",
                }}
              >
                Note: {ev.statusReason}
              </div>
            ) : null}
          </div>
        </article>
      ))}
      {events.length > pageSize ? (
        <div
          data-testid="events-pagination"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingTop: 4,
            fontSize: 13,
            color: "var(--hc-text-secondary)",
          }}
        >
          <span>
            Page {safePage} of {totalPages} ({events.length} events)
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="events-page-prev"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={{ padding: "6px 12px", fontSize: 12 }}
            >
              Previous
            </button>
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="events-page-next"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              style={{ padding: "6px 12px", fontSize: 12 }}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
