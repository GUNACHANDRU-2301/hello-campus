export function Banner({
  tone,
  title,
  message,
  testId,
}: {
  readonly tone: "danger" | "success" | "info" | "warning";
  readonly title: string;
  readonly message: string;
  readonly testId?: string;
}) {
  const vars = {
    danger: {
      bg: "var(--hc-danger-bg)",
      fg: "var(--hc-danger-fg)",
      border: "var(--hc-danger-border)",
    },
    success: {
      bg: "var(--hc-success-bg)",
      fg: "var(--hc-success-fg)",
      border: "var(--hc-success-border)",
    },
    info: {
      bg: "var(--hc-info-bg)",
      fg: "var(--hc-info-fg)",
      border: "var(--hc-info-border)",
    },
    warning: {
      bg: "var(--hc-warning-bg)",
      fg: "var(--hc-warning-fg)",
      border: "var(--hc-warning-border)",
    },
  }[tone];

  return (
    <div
      data-testid={testId}
      className="hc-banner"
      style={{
        backgroundColor: vars.bg,
        color: vars.fg,
        borderColor: vars.border,
      }}
      role={tone === "danger" ? "alert" : "status"}
    >
      <div style={{ fontWeight: 700, marginBottom: 2 }}>{title}</div>
      <div>{message}</div>
    </div>
  );
}

export function StatusPill({
  label,
  tone = "neutral",
}: {
  readonly label: string;
  readonly tone?: "success" | "warning" | "danger" | "info" | "neutral";
}) {
  const style =
    tone === "neutral"
      ? {
          bg: "var(--hc-surface-muted)",
          fg: "var(--hc-text-secondary)",
          border: "var(--hc-border)",
        }
      : {
          bg: `var(--hc-${tone}-bg)`,
          fg: `var(--hc-${tone}-fg)`,
          border: `var(--hc-${tone}-border)`,
        };

  return (
    <span
      className="hc-badge"
      style={{
        backgroundColor: style.bg,
        color: style.fg,
        borderColor: style.border,
      }}
    >
      {label}
    </span>
  );
}

export function SkeletonBlock({
  height = 18,
  width = "100%",
}: {
  readonly height?: number;
  readonly width?: string;
}) {
  return (
    <div className="hc-skeleton" style={{ height, width }} aria-hidden="true" />
  );
}
