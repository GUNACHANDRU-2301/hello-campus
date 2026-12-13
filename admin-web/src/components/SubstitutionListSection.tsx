import type { SubstitutionDto } from "../api/substitutionsEndpoints";
import { Banner, StatusPill } from "./Feedback";

export function SubstitutionListSection({
  substitutions,
  isLoading,
  isError,
  errorMsg,
  onCancelRequest,
}: {
  readonly substitutions: readonly SubstitutionDto[];
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly errorMsg: string;
  readonly onCancelRequest: (sub: SubstitutionDto) => void;
}) {
  if (isError) {
    return (
      <Banner
        tone="danger"
        title="Unable to load substitutions"
        message={errorMsg}
        testId="sub-list-error"
      />
    );
  }
  if (isLoading) {
    return (
      <div className="hc-card" style={{ fontSize: 14, color: "var(--hc-text-secondary)" }}>
        Loading substitutions...
      </div>
    );
  }
  if (substitutions.length === 0) {
    return (
      <Banner
        tone="info"
        title="No substitutions scheduled"
        message="Assign a substitute above when a faculty member needs cover for a period."
        testId="sub-empty-banner"
      />
    );
  }

  return (
    <div className="hc-card hc-table-wrap">
      <table className="hc-table" data-testid="substitutions-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Class &amp; Period</th>
            <th>Subject</th>
            <th>Original → Substitute</th>
            <th>Reason</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {substitutions.map((sub) => {
            const endPeriod = sub.periodNumber + Math.max(1, sub.periodSpan) - 1;
            const pTag =
              sub.periodSpan > 1
                ? `P${sub.periodNumber}-P${endPeriod}`
                : `P${sub.periodNumber}`;
            return (
              <tr key={sub.id} data-testid={`sub-row-${sub.id}`}>
                <td>{sub.date}</td>
                <td>
                  <strong>{sub.classCode}</strong> · Day {sub.dayOrder} {pTag}
                </td>
                <td>{sub.courseTitle}</td>
                <td>
                  {sub.originalFacultyInitials} ({sub.originalFacultyName}) →{" "}
                  <strong>
                    {sub.substituteFacultyInitials} ({sub.substituteFacultyName})
                  </strong>
                </td>
                <td>{sub.reason || "—"}</td>
                <td>
                  <StatusPill
                    label={sub.status}
                    tone={sub.status === "ACTIVE" ? "success" : "neutral"}
                  />
                </td>
                <td>
                  {sub.status === "ACTIVE" ? (
                    <button
                      type="button"
                      className="hc-btn hc-btn-danger"
                      style={{ padding: "4px 10px", fontSize: 12 }}
                      data-testid={`sub-cancel-${sub.id}`}
                      onClick={() => onCancelRequest(sub)}
                    >
                      Cancel
                    </button>
                  ) : (
                    <span style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}>
                      Cancelled
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
