import React, { useState } from "react";

import { useAuth } from "../auth/AuthContext";
import { Banner } from "../components/Feedback";
import { BrandLogo } from "../components/Logo";

export function ForcePasswordChangePage() {
  const { user, completeForcedRotation, signOut } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!currentPassword) {
      setError("Enter your current password.");
      return;
    }
    if (
      newPassword.length < 8 ||
      !/[a-z]/.test(newPassword) ||
      !/[A-Z]/.test(newPassword) ||
      !/\d/.test(newPassword)
    ) {
      setError(
        "New password must be at least 8 characters and include upper, lower, and a number.",
      );
      return;
    }
    if (newPassword === currentPassword) {
      setError("New password must differ from current password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await completeForcedRotation(currentPassword, newPassword);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update password.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      data-testid="force-password-page"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div className="hc-card" style={{ width: "100%", maxWidth: 460 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginBottom: 16,
          }}
        >
          <BrandLogo size={38} />
          <div>
            <h1 style={{ margin: 0, fontSize: 20 }}>Set a new password</h1>
            <p
              style={{
                margin: 0,
                fontSize: 13,
                color: "var(--hc-text-secondary)",
              }}
            >
              Signed in as {user?.email}. Rotate your temporary password before
              continuing.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: 14 }}
        >
          {error ? (
            <Banner
              tone="danger"
              title="Password update failed"
              message={error}
              testId="force-pw-error"
            />
          ) : null}

          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <span>Current Password</span>
            <input
              data-testid="force-pw-current"
              className="hc-input"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={loading}
            />
          </label>

          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <span>New Password</span>
            <input
              data-testid="force-pw-new"
              className="hc-input"
              type="password"
              placeholder="8+ chars with uppercase, lowercase & number"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={loading}
            />
          </label>

          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <span>Confirm New Password</span>
            <input
              data-testid="force-pw-confirm"
              className="hc-input"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={loading}
            />
          </label>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              type="submit"
              data-testid="force-pw-submit"
              className="hc-btn hc-btn-primary"
              disabled={loading}
              style={{ flex: 1 }}
            >
              {loading ? "Updating..." : "Save & Continue"}
            </button>
            <button
              type="button"
              className="hc-btn hc-btn-ghost"
              disabled={loading}
              onClick={() => void signOut()}
            >
              Sign Out
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
