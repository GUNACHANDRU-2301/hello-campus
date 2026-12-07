import { MoreVertical } from "lucide-react";

export interface DataTableAction {
  readonly label: string;
  readonly onClick: () => void;
  readonly danger?: boolean;
  readonly disabled?: boolean;
}

export function DataTableRowActions({
  rowKey,
  actions,
  isOpen,
  onToggle,
  onClose,
}: {
  readonly rowKey: string;
  readonly actions: readonly DataTableAction[];
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  readonly onClose: () => void;
}) {
  if (actions.length === 0) return null;
  return (
    <div className="hc-action-menu-wrap">
      <button
        type="button"
        className="hc-btn hc-btn-ghost"
        aria-label={`Row actions for ${rowKey}`}
        data-testid={`row-actions-${rowKey}`}
        style={{ padding: "4px 8px" }}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      >
        <MoreVertical size={15} />
      </button>
      {isOpen ? (
        <div className="hc-action-menu" role="menu">
          {actions.map((act) => (
            <button
              key={act.label}
              type="button"
              role="menuitem"
              className="hc-btn hc-btn-ghost"
              disabled={act.disabled}
              style={{
                justifyContent: "flex-start",
                border: "none",
                padding: "7px 10px",
                fontSize: 13,
                ...(act.danger ? { color: "var(--hc-danger-fg)" } : {}),
              }}
              onClick={() => {
                onClose();
                act.onClick();
              }}
            >
              {act.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
