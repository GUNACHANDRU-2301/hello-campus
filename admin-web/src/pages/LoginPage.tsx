import { Moon, Sun } from "lucide-react";
import React, { useState } from "react";

import { useAuth } from "../auth/AuthContext";
import { Banner } from "../components/Feedback";
import { ADMIN_LEGAL_URLS } from "../config/legalUrls";
import { BrandLogo } from "../components/Logo";
import { useTheme } from "../theme/ThemeProvider";

export function LoginPage() {
  const { signIn } = useAuth();
  const { mode, toggleMode } = useTheme();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const trimmed = identifier.trim();
    if (!trimmed) {
      setError("Enter your Register Number, Staff ID, or Email.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await signIn(trimmed, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      data-testid="admin-login-page"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div className="hc-card" style={{ width: "100%", maxWidth: 440 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 20,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <BrandLogo size={42} />
            <div>
              <h1 style={{ margin: 0, fontSize: 20 }}>Hello Campus Admin</h1>
              <p
                style={{
                  margin: 0,
                  fontSize: 13,
                  color: "var(--hc-text-secondary)",
                }}
              >
                Super Admin, College Admin & HOD Portal
              </p>
            </div>
          </div>
          <button
            type="button"
            className="hc-btn hc-btn-ghost"
            aria-label="Toggle color theme"
            onClick={toggleMode}
          >
            {mode === "light" ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: 14 }}
        >
          {error ? (
            <Banner
              tone="danger"
              title="Sign in failed"
              message={error}
              testId="login-error"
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
            <span>Register Number / Staff ID / Email</span>
            <input
              data-testid="login-identifier"
              className="hc-input"
              type="text"
              autoComplete="username"
              placeholder="e.g. hod.demo@campus.edu or FAC-DEMO-01"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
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
            <span>Password</span>
            <input
              data-testid="login-password"
              className="hc-input"
              type="password"
              autoComplete="current-password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
            />
          </label>

          <button
            type="submit"
            data-testid="login-submit"
            className="hc-btn hc-btn-primary"
            disabled={loading}
            style={{ marginTop: 4 }}
          >
            {loading ? "Signing In..." : "Sign In"}
          </button>
        </form>

        <div
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: "1px solid var(--hc-border)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 12,
            color: "var(--hc-text-secondary)",
          }}
        >
          <span>Hello Campus</span>
          <span style={{ display: "flex", gap: 12 }}>
            <a
              href={ADMIN_LEGAL_URLS.privacyPolicy}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="login-privacy-link"
              style={{ color: "var(--hc-accent-text)", fontWeight: 600 }}
            >
              Privacy Policy
            </a>
            <a
              href={ADMIN_LEGAL_URLS.deleteAccount}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="login-delete-account-link"
              style={{ color: "var(--hc-text-secondary)" }}
            >
              Delete Account
            </a>
          </span>
        </div>
      </div>
    </div>
  );
}
