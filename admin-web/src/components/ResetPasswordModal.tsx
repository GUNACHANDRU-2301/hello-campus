import { useState } from "react";

import type { ResetUserPasswordDto, ProvisionedUserDto } from "../api/types";
import { Banner } from "./Feedback";
import { Modal } from "./Modal";

export function ResetPasswordModal({
  targetUser,
  isPending,
  errorMessage,
  result,
  onClose,
  onSubmit,
}: {
  readonly targetUser: ProvisionedUserDto;
  readonly isPending: boolean;
  readonly errorMessage: string | null;
  readonly result: ResetUserPasswordDto | null;
  readonly onClose: () => void;
  readonly onSubmit: (temporaryPassword?: string) => void;
}) {
  const [tempPassword, setTempPassword] = useState("");
  const [copied, setCopied] = useState(false);

  return (
    <Modal
      title="Reset Password"
      subtitle={`${targetUser.fullName} (${targetUser.email})`}
      testId="reset-password-modal"
      onClose={onClose}
    >
      {errorMessage ? (
        <Banner
          tone="danger"
          title="Password reset failed"
          message={errorMessage}
          testId="reset-password-error"
        />
      ) : null}

      {result ? (
        <div
          data-testid="reset-password-result"
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          <Banner
            tone="success"
            title="Password reset confirmed"
            message="All active refresh tokens were revoked and password rotation is required at next login."
          />
          {result.temporaryPassword ? (
            <div
              className="hc-card"
              data-testid="generated-temp-password-box"
              style={{ display: "flex", flexDirection: "column", gap: 8 }}
            >
              <div style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}>
                One-time generated temporary password (not stored in plain
                text):
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <code style={{ fontSize: 15, fontWeight: 700 }}>
                  {result.temporaryPassword}
                </code>
                <button
                  type="button"
                  className="hc-btn hc-btn-secondary"
                  onClick={() => {
                    void navigator.clipboard?.writeText(
                      result.temporaryPassword!,
                    );
                    setCopied(true);
                  }}
                >
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          ) : null}
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="button"
              className="hc-btn hc-btn-primary"
              onClick={onClose}
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(tempPassword.trim() || undefined);
          }}
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <span>Temporary Password (leave blank to auto-generate)</span>
            <input
              type="password"
              data-testid="reset-temp-password-input"
              className="hc-input"
              placeholder="Auto-generate strong password if empty"
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
              disabled={isPending}
            />
          </label>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="reset-password-submit-btn"
              className="hc-btn hc-btn-primary"
              disabled={isPending}
            >
              {isPending ? "Resetting..." : "Reset Password"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
