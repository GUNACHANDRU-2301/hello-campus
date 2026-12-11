import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { adminApi } from "../api/endpoints";
import type { ClassSectionDto } from "../api/types";
import { useToast } from "../components/ToastProvider";

export function useClassActions() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmToggle, setConfirmToggle] = useState<ClassSectionDto | null>(
    null,
  );
  const [confirmDeleteClass, setConfirmDeleteClass] =
    useState<ClassSectionDto | null>(null);
  const [departmentId, setDepartmentId] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [academicBatch, setAcademicBatch] = useState("2026-2028");
  const [semesterText, setSemesterText] = useState("1");
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: adminApi.createClass,
    onSuccess: (created) => {
      setDrawerOpen(false);
      setCode("");
      setName("");
      setFormError(null);
      showToast({
        tone: "success",
        title: "Class created",
        message: `${created.code} (${created.name}) was saved in ${created.departmentCode}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "classes"] });
    },
    onError: (err) =>
      setFormError(err instanceof Error ? err.message : "Request failed."),
  });

  const toggleMutation = useMutation({
    mutationFn: (vars: { readonly id: string; readonly isActive: boolean }) =>
      adminApi.updateClass(vars.id, { isActive: vars.isActive }),
    onSuccess: (updated) => {
      setConfirmToggle(null);
      showToast({
        tone: "success",
        title: "Class updated",
        message: `${updated.code} is now ${updated.isActive ? "Active" : "Inactive"}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "classes"] });
    },
    onError: (err) => {
      setConfirmToggle(null);
      showToast({
        tone: "danger",
        title: "Could not update class",
        message: err instanceof Error ? err.message : "Request failed.",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteClass(id),
    onSuccess: (deleted) => {
      setConfirmDeleteClass(null);
      setDeleteError(null);
      showToast({
        tone: "success",
        title: "Class deleted",
        message: `${deleted.code} (${deleted.name}) was deleted by the server.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "classes"] });
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Delete failed.";
      setDeleteError(msg);
      showToast({
        tone: "danger",
        title: "Could not delete class",
        message: msg,
      });
    },
  });

  return {
    drawerOpen,
    setDrawerOpen,
    confirmToggle,
    setConfirmToggle,
    confirmDeleteClass,
    setConfirmDeleteClass,
    departmentId,
    setDepartmentId,
    code,
    setCode,
    name,
    setName,
    academicBatch,
    setAcademicBatch,
    semesterText,
    setSemesterText,
    formError,
    setFormError,
    deleteError,
    setDeleteError,
    createMutation,
    toggleMutation,
    deleteMutation,
  };
}
