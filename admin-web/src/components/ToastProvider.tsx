import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export interface ToastInput {
  readonly tone: "success" | "danger" | "info";
  readonly title: string;
  readonly message: string;
}

interface ToastItem extends ToastInput {
  readonly id: number;
}

interface ToastContextValue {
  readonly showToast: (toast: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({
  children,
}: {
  readonly children: React.ReactNode;
}) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, []);

  const showToast = useCallback((toast: ToastInput) => {
    const id = nextIdRef.current++;
    setToasts((prev) => [...prev, { ...toast, id }]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
    timersRef.current.push(timer);
  }, []);

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toasts.length > 0 ? (
        <div
          className="hc-toast-stack"
          role="region"
          aria-live="polite"
          data-testid="toast-stack"
        >
          {toasts.map((t) => {
            const toneKey =
              t.tone === "success"
                ? "success"
                : t.tone === "danger"
                  ? "danger"
                  : "info";
            return (
              <div
                key={t.id}
                data-testid={`toast-${t.tone}`}
                className="hc-banner"
                style={{
                  backgroundColor: `var(--hc-${toneKey}-bg)`,
                  color: `var(--hc-${toneKey}-fg)`,
                  borderColor: `var(--hc-${toneKey}-border)`,
                  boxShadow: "0 8px 20px rgba(0,0,0,0.16)",
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{t.title}</div>
                  <div style={{ fontSize: 13 }}>{t.message}</div>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  className="hc-btn hc-btn-ghost"
                  style={{ padding: "2px 8px", fontSize: 12 }}
                  onClick={() =>
                    setToasts((prev) => prev.filter((x) => x.id !== t.id))
                  }
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) return { showToast: () => undefined };
  return ctx;
}
