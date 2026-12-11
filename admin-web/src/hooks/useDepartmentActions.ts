import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { adminApi } from "../api/endpoints";
import type { DepartmentDto } from "../api/types";
import { useToast } from "../components/ToastProvider";

export function useDepartmentActions() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<DepartmentDto | null>(null);
  const [confirmToggleDept, setConfirmToggleDept] =
    useState<DepartmentDto | null>(null);
  const [confirmDeleteDept, setConfirmDeleteDept] =
    useState<DepartmentDto | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (input: { readonly code: string; readonly name: string }) =>
      adminApi.createDepartment(input),
    onSuccess: (created) => {
      setDrawerOpen(false);
      setCode("");
      setName("");
      setFormError(null);
      showToast({
        tone: "success",
        title: "Department created",
        message: `${created.code} (${created.name}) was saved by the server.`,
      });
      void queryClient.invalidateQueries({
        queryKey: ["admin", "departments"],
      });
    },
    onError: (err) =>
      setFormError(err instanceof Error ? err.message : "Request failed."),
  });

  const updateMutation = useMutation({
    mutationFn: (vars: {
      readonly id: string;
      readonly name?: string;
      readonly isActive?: boolean;
    }) =>
      adminApi.updateDepartment(vars.id, {
        ...(vars.name !== undefined ? { name: vars.name } : {}),
        ...(vars.isActive !== undefined ? { isActive: vars.isActive } : {}),
      }),
    onSuccess: (updated) => {
      setDrawerOpen(false);
      setEditingDept(null);
      setConfirmToggleDept(null);
      setFormError(null);
      showToast({
        tone: "success",
        title: "Department updated",
        message: `${updated.code} is now ${updated.isActive ? "Active" : "Inactive"}.`,
      });
      void queryClient.invalidateQueries({
        queryKey: ["admin", "departments"],
      });
    },
    onError: (err) => {
      setConfirmToggleDept(null);
      setFormError(err instanceof Error ? err.message : "Request failed.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteDepartment(id),
    onSuccess: (deleted) => {
      setConfirmDeleteDept(null);
      setDeleteError(null);
      showToast({
        tone: "success",
        title: "Department deleted",
        message: `${deleted.code} (${deleted.name}) was deleted by the server.`,
      });
      void queryClient.invalidateQueries({
        queryKey: ["admin", "departments"],
      });
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Delete failed.";
      setDeleteError(msg);
      showToast({
        tone: "danger",
        title: "Could not delete department",
        message: msg,
      });
    },
  });

  return {
    drawerOpen,
    setDrawerOpen,
    editingDept,
    setEditingDept,
    confirmToggleDept,
    setConfirmToggleDept,
    confirmDeleteDept,
    setConfirmDeleteDept,
    code,
    setCode,
    name,
    setName,
    formError,
    setFormError,
    deleteError,
    setDeleteError,
    createMutation,
    updateMutation,
    deleteMutation,
  };
}
