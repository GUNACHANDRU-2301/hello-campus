import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { adminApi } from "../api/endpoints";
import type { ClassSectionDto } from "../api/types";
import { useToast } from "../components/ToastProvider";

export function useClassActions() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassSectionDto | null>(null);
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

  const invalidateClassCaches = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin", "classes"] });
    void queryClient.invalidateQueries({ queryKey: ["classes"] });
    void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
  };

  const openCreateDrawer = () => {
    setEditingClass(null);
    setCode("");
    setName("");
    setAcademicBatch("2026-2028");
    setSemesterText("1");
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (cls: ClassSectionDto) => {
    setEditingClass(cls);
    setDepartmentId(cls.departmentId);
    setCode(cls.code);
    setName(cls.name);
    setAcademicBatch(cls.academicBatch);
    setSemesterText(String(cls.semester));
    setFormError(null);
    setDrawerOpen(true);
  };

  const createMutation = useMutation({
    mutationFn: adminApi.createClass,
    onSuccess: (created) => {
      setDrawerOpen(false);
      setEditingClass(null);
      setCode("");
      setName("");
      setFormError(null);
      showToast({
        tone: "success",
        title: "Class created",
        message: `${created.code} (${created.name}) was saved in ${created.departmentCode}.`,
      });
      invalidateClassCaches();
    },
    onError: (err) =>
      setFormError(err instanceof Error ? err.message : "Request failed."),
  });

  const editMutation = useMutation({
    mutationFn: (vars: {
      readonly id: string;
      readonly code: string;
      readonly name: string;
      readonly academicBatch: string;
      readonly semester: number;
    }) =>
      adminApi.updateClass(vars.id, {
        code: vars.code,
        name: vars.name,
        academicBatch: vars.academicBatch,
        semester: vars.semester,
      }),
    onSuccess: (updated) => {
      setDrawerOpen(false);
      setEditingClass(null);
      setFormError(null);
      showToast({
        tone: "success",
        title: "Class updated",
        message: `${updated.code} (${updated.name}) was updated cleanly.`,
      });
      invalidateClassCaches();
    },
    onError: (err) =>
      setFormError(err instanceof Error ? err.message : "Update failed."),
  });

  const toggleMutation = useMutation({
    mutationFn: (vars: { readonly id: string; readonly isActive: boolean }) =>
      adminApi.updateClass(vars.id, { isActive: vars.isActive }),
    onSuccess: (updated) => {
      setConfirmToggle(null);
      setConfirmDeleteClass(null);
      showToast({
        tone: "success",
        title: "Class updated",
        message: `${updated.code} is now ${updated.isActive ? "Active" : "Inactive"}.`,
      });
      invalidateClassCaches();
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
      invalidateClassCaches();
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Delete failed.";
      setDeleteError(msg);
      showToast({
        tone: "danger",
        title: "Could not delete class",
        message: msg,
      });
      void queryClient.invalidateQueries({
        queryKey: ["admin", "classes"],
      });
    },
  });

  return {
    drawerOpen,
    setDrawerOpen,
    editingClass,
    setEditingClass,
    openCreateDrawer,
    openEditDrawer,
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
    editMutation,
    toggleMutation,
    deleteMutation,
  };
}
