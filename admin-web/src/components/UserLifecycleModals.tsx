import { ConfirmDialog } from "./ConfirmDialog";
import { ResetPasswordModal } from "./ResetPasswordModal";
import type { useUserLifecycle } from "../hooks/useUserLifecycle";

const LABELS = {
  unlock: { title: "Unlock Account", btn: "Unlock" },
  deactivate: { title: "Deactivate Account", btn: "Deactivate" },
  reactivate: { title: "Reactivate Account", btn: "Reactivate" },
} as const;

export function UserLifecycleModals({
  lifecycle,
}: {
  readonly lifecycle: ReturnType<typeof useUserLifecycle>;
}) {
  const {
    resetTarget,
    resetError,
    resetResult,
    resetMutation,
    confirmState,
    lifecycleMutation,
  } = lifecycle;
  const cfg = confirmState ? LABELS[confirmState.type] : null;

  return (
    <>
      {resetTarget ? (
        <ResetPasswordModal
          targetUser={resetTarget}
          isPending={resetMutation.isPending}
          errorMessage={resetError}
          result={resetResult}
          onClose={() => lifecycle.setResetTarget(null)}
          onSubmit={(temporaryPassword) =>
            resetMutation.mutate({ id: resetTarget.id, temporaryPassword })
          }
        />
      ) : null}

      {confirmState && cfg ? (
        <ConfirmDialog
          title={cfg.title}
          message={`Are you sure you want to ${confirmState.type} ${confirmState.target.fullName} (${confirmState.target.email})?`}
          confirmLabel={cfg.btn}
          destructive={confirmState.type === "deactivate"}
          isPending={lifecycleMutation.isPending}
          onCancel={() => lifecycle.setConfirmState(null)}
          onConfirm={() => lifecycleMutation.mutate(confirmState)}
        />
      ) : null}
    </>
  );
}
