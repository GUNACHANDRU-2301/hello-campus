import { useEffect } from "react";

export function Modal({
  title,
  subtitle,
  variant = "modal",
  testId,
  onClose,
  children,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly variant?: "modal" | "drawer";
  readonly testId?: string;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const isDrawer = variant === "drawer";

  return (
    <div
      className={`hc-modal-backdrop${isDrawer ? " hc-drawer-backdrop" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid={testId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`hc-card${isDrawer ? " hc-drawer-panel" : ""}`}
        style={{
          ...(isDrawer
            ? {}
            : {
                maxWidth: 540,
                width: "100%",
                maxHeight: "90vh",
                overflowY: "auto",
              }),
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 12,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
            {subtitle ? (
              <div style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}>
                {subtitle}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="hc-btn hc-btn-ghost"
            aria-label="Close dialog"
            data-testid="modal-close-btn"
            onClick={onClose}
          >
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
