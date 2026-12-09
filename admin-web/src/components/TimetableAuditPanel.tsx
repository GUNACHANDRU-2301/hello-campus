import { formatDateTime12h } from "../api/timeFormat";
import type { TimetableAuditDto } from "../api/types";
import { StatusPill } from "./Feedback";

export function TimetableAuditPanel({
  audits,
}: {
  readonly audits: readonly TimetableAuditDto[];
}) {
  return (
    <div className="hc-card" data-testid="timetable-audit-panel">
      <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>
        Timetable Audit History
      </h3>
      {audits.length === 0 ? (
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
              {audits.map((a) => (
                <tr key={a.id}>
                  <td style={{ whiteSpace: "nowrap", fontSize: 12 }}>
                    {formatDateTime12h(a.createdAt)}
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
  );
}
