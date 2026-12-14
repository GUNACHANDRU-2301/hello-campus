import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { adminApi } from "../api/endpoints";
import type {
  AuthUserDto,
  ProvisionedUserDto,
  ResetUserPasswordDto,
} from "../api/types";
import type { DataTableAction } from "../components/DataTableRowActions";
import { useToast } from "../components/ToastProvider";
import { isUserLocked } from "../components/userColumns";

const ADMIN_ROLE_CODES = new Set([
  "SUPER_ADMIN",
  "COLLEGE_ADMIN",
  "DEPARTMENT_ADMIN",
]);

export function useUserLifecycle({
  actor,
  canWrite,
  canAssignRoles,
  canManageAdmins,
  onOpenAssign,
  onOpenEditStudent,
}: {
  readonly actor: AuthUserDto | null;
  readonly canWrite: boolean;
  readonly canAssignRoles: boolean;
  readonly canManageAdmins: boolean;
  readonly onOpenAssign: (row: ProvisionedUserDto) => void;
  readonly onOpenEditStudent?: (row: ProvisionedUserDto) => void;
}) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [resetTarget, setResetTarget] = useState<ProvisionedUserDto | null>(
    null,
  );
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetResult, setResetResult] = useState<ResetUserPasswordDto | null>(
    null,
  );
  const [confirmState, setConfirmState] = useState<{
    readonly type: "unlock" | "deactivate" | "reactivate";
    readonly target: ProvisionedUserDto;
  } | null>(null);

  const invalidateUsers = () =>
    void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });

  const resetMutation = useMutation({
    mutationFn: ({
      id,
      temporaryPassword,
    }: {
      id: string;
      temporaryPassword?: string;
    }) => adminApi.resetUserPassword(id, temporaryPassword),
    onSuccess: (res) => {
      setResetError(null);
      setResetResult(res);
      showToast({
        tone: "success",
        title: "Password reset",
        message: `${res.user.fullName} must set a new password at next sign in.`,
      });
      invalidateUsers();
    },
    onError: (err) =>
      setResetError(
        err instanceof Error ? err.message : "Unable to reset password.",
      ),
  });

  const lifecycleMutation = useMutation({
    mutationFn: ({
      type,
      target,
    }: {
      type: "unlock" | "deactivate" | "reactivate";
      target: ProvisionedUserDto;
    }) => {
      if (type === "unlock") return adminApi.unlockUser(target.id);
      if (type === "deactivate") return adminApi.deactivateUser(target.id);
      return adminApi.reactivateUser(target.id);
    },
    onSuccess: (updated, vars) => {
      const label =
        vars.type === "unlock"
          ? "Account unlocked"
          : vars.type === "deactivate"
            ? "Account deactivated"
            : "Account reactivated";
      setConfirmState(null);
      showToast({
        tone: "success",
        title: label,
        message: `${updated.fullName} updated.`,
      });
      invalidateUsers();
    },
    onError: (err) => {
      setConfirmState(null);
      showToast({
        tone: "danger",
        title: "Action failed",
        message:
          err instanceof Error ? err.message : "Unable to update account.",
      });
    },
  });

  const buildRowActions = (row: ProvisionedUserDto): DataTableAction[] => {
    const actions: DataTableAction[] = [];
    if (canAssignRoles) {
      actions.push({ label: "Assign Role", onClick: () => onOpenAssign(row) });
    }
    const targetIsAdmin =
      row.roles.some((r) => ADMIN_ROLE_CODES.has(r)) ||
      Boolean(row.assignments?.some((a) => a.isWebOnly));
    if (canWrite && !(targetIsAdmin && !canManageAdmins)) {
      if (row.student && onOpenEditStudent) {
        actions.push({
          label: "Edit Student Details",
          onClick: () => onOpenEditStudent(row),
        });
      }
      if (isUserLocked(row)) {
        actions.push({
          label: "Unlock Account",
          onClick: () => setConfirmState({ type: "unlock", target: row }),
        });
      }
      if (row.id !== actor?.id) {
        actions.push({
          label: "Reset Password",
          onClick: () => {
            setResetError(null);
            setResetResult(null);
            setResetTarget(row);
          },
        });
        actions.push(
          row.isActive
            ? {
                label: "Deactivate User",
                danger: true,
                onClick: () =>
                  setConfirmState({ type: "deactivate", target: row }),
              }
            : {
                label: "Reactivate User",
                onClick: () =>
                  setConfirmState({ type: "reactivate", target: row }),
              },
        );
      }
    }
    return actions;
  };

  return {
    invalidateUsers,
    resetTarget,
    setResetTarget,
    resetError,
    resetResult,
    resetMutation,
    confirmState,
    setConfirmState,
    lifecycleMutation,
    buildRowActions,
  };
}
