import { Banner } from "./Feedback";
import { Modal } from "./Modal";

export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Confirm",
  destructive = false,
  isPending = false,
  error = null,
  onConfirm,
  onCancel,
}: {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel?: string;
  readonly destructive?: boolean;
  readonly isPending?: boolean;
  readonly error?: string | null;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  return (
    <Modal title={title} testId="confirm-dialog" onClose={onCancel}>
      <p style={{ margin: 0, fontSize: 14, color: "var(--hc-text-secondary)" }}>
        {message}
      </p>
      {error ? (
        <Banner
          tone="danger"
          title="Cannot complete action"
          message={error}
          testId="confirm-dialog-error"
        />
      ) : null}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <button
          type="button"
          className="hc-btn hc-btn-secondary"
          data-testid="confirm-dialog-cancel"
          disabled={isPending}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="button"
          className={`hc-btn ${destructive ? "hc-btn-danger" : "hc-btn-primary"}`}
          data-testid="confirm-dialog-confirm"
          disabled={isPending}
          onClick={onConfirm}
        >
          {isPending ? "Processing..." : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
