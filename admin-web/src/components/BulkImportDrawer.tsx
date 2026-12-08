import { useMutation } from "@tanstack/react-query";
import { Download, Upload } from "lucide-react";
import { useState } from "react";

import { triggerCsvDownload } from "../api/csvDownload";
import { adminApi } from "../api/endpoints";
import type {
  BulkAccountType,
  BulkImportCommitDto,
  BulkImportPreviewDto,
} from "../api/types";
import {
  BulkImportCommitPanel,
  BulkImportPreviewPanel,
} from "./BulkImportResults";
import { Banner } from "./Feedback";
import { Modal } from "./Modal";
import { useToast } from "./ToastProvider";

const MAX_BYTES = 2 * 1024 * 1024;

export function BulkImportDrawer({
  onClose,
  onCommitted,
}: {
  readonly onClose: () => void;
  readonly onCommitted: () => void;
}) {
  const { showToast } = useToast();
  const [accountType, setAccountType] = useState<BulkAccountType>("STUDENT");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<BulkImportPreviewDto | null>(null);
  const [commitResult, setCommitResult] = useState<BulkImportCommitDto | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const templateMutation = useMutation({
    mutationFn: (type: BulkAccountType) =>
      adminApi.downloadImportTemplate(type),
    onSuccess: (csv, type) => {
      triggerCsvDownload(
        `hello-campus-${type.toLowerCase()}-template.csv`,
        csv,
      );
    },
    onError: (err) =>
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to download template.",
      ),
  });

  const previewMutation = useMutation({
    mutationFn: ({ type, file }: { type: BulkAccountType; file: File }) =>
      adminApi.previewUsersBulkImport(type, file),
    onSuccess: (data) => {
      setErrorMsg(null);
      setPreview(data);
    },
    onError: (err) => {
      setPreview(null);
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to validate CSV file.",
      );
    },
  });

  const commitMutation = useMutation({
    mutationFn: ({ type, file }: { type: BulkAccountType; file: File }) =>
      adminApi.commitUsersBulkImport(type, file),
    onSuccess: (result) => {
      setErrorMsg(null);
      setCommitResult(result);
      onCommitted();
      showToast({
        tone: "success",
        title: "Bulk import committed",
        message: `Imported ${result.importedCount} ${result.accountType.toLowerCase()} account(s).`,
      });
    },
    onError: (err) =>
      setErrorMsg(err instanceof Error ? err.message : "Bulk import failed."),
  });

  const isBusy =
    templateMutation.isPending ||
    previewMutation.isPending ||
    commitMutation.isPending;

  return (
    <Modal
      variant="drawer"
      title="Bulk Import Users (CSV)"
      subtitle="Upload up to 1,000 rows (max 2 MB). Dry-run validates every row before committing."
      testId="bulk-import-drawer"
      onClose={onClose}
    >
      {errorMsg ? (
        <Banner
          tone="danger"
          title="Import error"
          message={errorMsg}
          testId="bulk-import-error"
        />
      ) : null}

      <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
        <label
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: 6,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <span>Account Type</span>
          <select
            data-testid="bulk-account-type"
            className="hc-select"
            value={accountType}
            disabled={isBusy || Boolean(commitResult)}
            onChange={(e) => {
              setAccountType(e.target.value as BulkAccountType);
              setPreview(null);
              setErrorMsg(null);
            }}
          >
            <option value="STUDENT">Students (DOB initial password)</option>
            <option value="FACULTY">
              Faculty (temp or auto-generated password)
            </option>
          </select>
        </label>
        <button
          type="button"
          className="hc-btn hc-btn-secondary"
          data-testid="bulk-download-template-btn"
          disabled={isBusy}
          onClick={() => templateMutation.mutate(accountType)}
        >
          <Download size={14} /> Template
        </button>
      </div>

      {!commitResult ? (
        <>
          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <span>CSV File</span>
            <input
              type="file"
              accept=".csv,text/csv"
              data-testid="bulk-csv-input"
              className="hc-input"
              disabled={isBusy}
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setPreview(null);
                if (file && file.size > MAX_BYTES) {
                  setSelectedFile(null);
                  setErrorMsg("Selected file exceeds 2 MB limit.");
                  return;
                }
                setErrorMsg(null);
                setSelectedFile(file);
              }}
            />
          </label>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="bulk-preview-btn"
              disabled={!selectedFile || isBusy}
              onClick={() => {
                if (selectedFile) {
                  previewMutation.mutate({
                    type: accountType,
                    file: selectedFile,
                  });
                }
              }}
            >
              <Upload size={14} />
              {previewMutation.isPending
                ? "Validating..."
                : "Validate & Preview"}
            </button>
            <button
              type="button"
              className="hc-btn hc-btn-primary"
              data-testid="bulk-commit-btn"
              disabled={
                !selectedFile ||
                !preview ||
                preview.errorCount > 0 ||
                preview.validCount === 0 ||
                isBusy
              }
              onClick={() => {
                if (selectedFile) {
                  commitMutation.mutate({
                    type: accountType,
                    file: selectedFile,
                  });
                }
              }}
            >
              {commitMutation.isPending
                ? "Importing..."
                : `Commit (${preview?.validCount ?? 0} rows)`}
            </button>
          </div>
        </>
      ) : (
        <BulkImportCommitPanel result={commitResult} onDone={onClose} />
      )}

      {preview && !commitResult ? (
        <BulkImportPreviewPanel preview={preview} />
      ) : null}
    </Modal>
  );
}
