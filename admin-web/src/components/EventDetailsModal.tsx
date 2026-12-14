import { useQuery } from "@tanstack/react-query";
import { Paperclip } from "lucide-react";
import { useEffect, useState } from "react";

import type { EventAttachmentDto, EventDto } from "../api/eventTypes";
import {
  eventsWebApi,
  formatIstEventDateTime,
} from "../api/eventsEndpoints";
import { formatDateTime12h } from "../api/timeFormat";
import { Banner, SkeletonBlock, StatusPill } from "./Feedback";
import { Modal } from "./Modal";

export function EventDetailsModal({
  event,
  downloadingFileId,
  onDownloadAttachment,
  onClose,
}: {
  readonly event: EventDto;
  readonly downloadingFileId: string | null;
  readonly onDownloadAttachment: (att: EventAttachmentDto) => void;
  readonly onClose: () => void;
}) {
  const [posterObjectUrl, setPosterObjectUrl] = useState<string | null>(null);
  const posterUrl = event.poster?.url ?? null;

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (!posterUrl) {
      setPosterObjectUrl(null);
      return;
    }
    eventsWebApi
      .downloadFileBlob(posterUrl)
      .then((blob) => {
        if (!active || typeof URL.createObjectURL !== "function") return;
        objectUrl = URL.createObjectURL(blob);
        setPosterObjectUrl(objectUrl);
      })
      .catch(() => {
        if (active) setPosterObjectUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [posterUrl]);

  const historyQuery = useQuery({
    queryKey: ["events", "history", event.id],
    queryFn: () => eventsWebApi.history(event.id),
  });

  return (
    <Modal
      title={event.title}
      subtitle={`Organized by ${event.organizingDepartmentName ?? "Campus Administration"} · Created by ${event.createdByName}`}
      variant="drawer"
      testId="event-details-modal"
      onClose={onClose}
    >
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <StatusPill label={event.category.toUpperCase()} tone="info" />
        <StatusPill label={event.liveStatus} tone="success" />
        <StatusPill
          label={event.workflowStatus.replace("_", " ").toUpperCase()}
          tone="neutral"
        />
        <StatusPill label={`Visibility: ${event.visibility.toUpperCase()}`} tone="neutral" />
      </div>

      {event.statusReason ? (
        <Banner
          tone="warning"
          title="Status Note"
          message={event.statusReason}
          testId="event-detail-reason"
        />
      ) : null}

      {posterObjectUrl ? (
        <img
          src={posterObjectUrl}
          alt={event.poster?.fileName ?? "Event poster"}
          data-testid="event-detail-poster-img"
          style={{
            width: "100%",
            maxHeight: 220,
            objectFit: "cover",
            borderRadius: 12,
            border: "1px solid var(--hc-border)",
          }}
        />
      ) : event.poster ? (
        <div
          style={{
            padding: 10,
            borderRadius: 10,
            background: "var(--hc-surface-muted)",
            fontSize: 12,
          }}
        >
          Poster file: {event.poster.fileName}
        </div>
      ) : null}

      <div
        style={{
          padding: 12,
          borderRadius: 12,
          background: "var(--hc-surface-muted)",
          fontSize: 13,
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        <div>
          <strong>Venue:</strong> {event.venue}
        </div>
        <div>
          <strong>Starts:</strong> {formatIstEventDateTime(event.startsAtIso)}
        </div>
        <div>
          <strong>Ends:</strong> {formatIstEventDateTime(event.endsAtIso)}
          {event.isAllDay ? " (All Day)" : ""}
          {event.isMultiDay ? " · Multi-day" : ""}
        </div>
        {event.targetDepartmentName ? (
          <div>
            <strong>Department:</strong> {event.targetDepartmentName}
          </div>
        ) : null}
        {event.registrationUrl ? (
          <div>
            <strong>Registration:</strong>{" "}
            <a
              href={event.registrationUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--hc-accent-text)", fontWeight: 600 }}
            >
              {event.registrationUrl}
            </a>
          </div>
        ) : null}
      </div>

      <p style={{ margin: 0, fontSize: 14, whiteSpace: "pre-wrap" }}>
        {event.description}
      </p>

      {event.attachments.length > 0 ? (
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
            Attachments ({event.attachments.length})
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {event.attachments.map((att) => (
              <button
                key={att.id}
                type="button"
                className="hc-btn hc-btn-secondary"
                data-testid={`event-download-${att.fileId}`}
                disabled={downloadingFileId === att.fileId}
                onClick={() => onDownloadAttachment(att)}
                style={{ justifyContent: "space-between", fontSize: 12 }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Paperclip size={13} />
                  {att.fileName} ({att.sizeLabel})
                </span>
                <span>
                  {downloadingFileId === att.fileId ? "Downloading..." : "Download"}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
          Audit History
        </div>
        {historyQuery.isLoading ? (
          <SkeletonBlock height={48} />
        ) : historyQuery.isError ? (
          <Banner
            tone="danger"
            title="Could not load audit trail"
            message={
              historyQuery.error instanceof Error
                ? historyQuery.error.message
                : "Audit history unavailable"
            }
          />
        ) : (historyQuery.data ?? []).length === 0 ? (
          <div style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}>
            No audit records logged yet.
          </div>
        ) : (
          <div
            data-testid="event-audit-history"
            style={{ display: "flex", flexDirection: "column", gap: 6 }}
          >
            {(historyQuery.data ?? []).map((entry) => (
              <div
                key={entry.id}
                style={{
                  padding: "8px 10px",
                  borderRadius: 10,
                  border: "1px solid var(--hc-border)",
                  fontSize: 12,
                }}
              >
                <div style={{ fontWeight: 600 }}>{entry.summary}</div>
                <div style={{ color: "var(--hc-text-secondary)", marginTop: 2 }}>
                  {entry.action} · {entry.actorName ?? "System"} ·{" "}
                  {formatDateTime12h(entry.createdAtIso)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
