import { Download } from "lucide-react";

import {
  buildGeneratedCredentialsCsv,
  triggerCsvDownload,
} from "../api/csvDownload";
import type { BulkImportCommitDto, BulkImportPreviewDto } from "../api/types";
import { Banner, StatusPill } from "./Feedback";

export function BulkImportPreviewPanel({
  preview,
}: {
  readonly preview: BulkImportPreviewDto;
}) {
  return (
    <div
      data-testid="bulk-preview-panel"
      style={{ display: "flex", flexDirection: "column", gap: 10 }}
    >
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <StatusPill label={`Total: ${preview.totalRows}`} tone="info" />
        <StatusPill
          label={`Valid: ${preview.validCount}`}
          tone={preview.validCount > 0 ? "success" : "warning"}
        />
        <StatusPill
          label={`Errors: ${preview.errorCount}`}
          tone={preview.errorCount > 0 ? "danger" : "success"}
        />
      </div>

      {preview.errors.length > 0 ? (
        <div style={{ maxHeight: 210, overflowY: "auto" }}>
          <table className="hc-table" data-testid="bulk-errors-table">
            <thead>
              <tr>
                <th>Row</th>
                <th>Field</th>
                <th>Error</th>
              </tr>
            </thead>
            <tbody>
              {preview.errors.map((err, i) => (
                <tr key={`${err.rowNumber}-${i}`}>
                  <td>#{err.rowNumber}</td>
                  <td>{err.field ?? "—"}</td>
                  <td>{err.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {preview.previewRows.length > 0 ? (
        <div style={{ maxHeight: 180, overflowY: "auto" }}>
          <table className="hc-table">
            <thead>
              <tr>
                <th>Row</th>
                <th>Name</th>
                <th>ID</th>
                <th>Dept</th>
              </tr>
            </thead>
            <tbody>
              {preview.previewRows.map((r) => (
                <tr key={r.rowNumber}>
                  <td>#{r.rowNumber}</td>
                  <td>{r.fullName}</td>
                  <td>{r.identifier}</td>
                  <td>
                    {r.departmentSummary}
                    {r.classCode ? ` / ${r.classCode}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

export function BulkImportCommitPanel({
  result,
  onDone,
}: {
  readonly result: BulkImportCommitDto;
  readonly onDone: () => void;
}) {
  return (
    <div
      data-testid="bulk-commit-summary"
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
    >
      <Banner
        tone="success"
        title="Import completed"
        message={`Created ${result.importedCount} account(s) in one transaction.`}
      />
      {result.generatedPasswords.length > 0 ? (
        <div
          className="hc-card"
          data-testid="bulk-generated-passwords"
          style={{ display: "flex", flexDirection: "column", gap: 8 }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
            }}
          >
            <strong style={{ fontSize: 13 }}>
              One-time Generated Temporary Passwords (
              {result.generatedPasswords.length})
            </strong>
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="bulk-download-creds-btn"
              onClick={() =>
                triggerCsvDownload(
                  "faculty-temporary-passwords.csv",
                  buildGeneratedCredentialsCsv(result.generatedPasswords),
                )
              }
            >
              <Download size={14} /> Download Once
            </button>
          </div>
          <p
            style={{
              margin: 0,
              fontSize: 12,
              color: "var(--hc-text-secondary)",
            }}
          >
            Save or share these passwords now. They are never stored or logged
            in plain text.
          </p>
          <div style={{ maxHeight: 200, overflowY: "auto" }}>
            <table className="hc-table">
              <thead>
                <tr>
                  <th>Staff ID</th>
                  <th>Email</th>
                  <th>Temporary Password</th>
                </tr>
              </thead>
              <tbody>
                {result.generatedPasswords.map((g) => (
                  <tr key={g.staffId}>
                    <td>{g.staffId}</td>
                    <td>{g.email}</td>
                    <td>
                      <code>{g.temporaryPassword}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          type="button"
          className="hc-btn hc-btn-primary"
          onClick={onDone}
        >
          Done
        </button>
      </div>
    </div>
  );
}
