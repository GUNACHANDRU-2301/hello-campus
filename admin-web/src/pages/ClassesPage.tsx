import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";

import { adminApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { Banner, StatusPill } from "../components/Feedback";

export function ClassesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canWrite = Boolean(user?.permissions.includes("classes:write"));

  const [filterDeptId, setFilterDeptId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [academicBatch, setAcademicBatch] = useState("2026-2028");
  const [semester, setSemester] = useState("1");
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger";
    title: string;
    message: string;
  } | null>(null);

  const departmentsQuery = useQuery({
    queryKey: ["admin", "departments"],
    queryFn: adminApi.listDepartments,
  });
  const classesQuery = useQuery({
    queryKey: ["admin", "classes", filterDeptId || "all"],
    queryFn: () => adminApi.listClasses(filterDeptId || undefined),
  });

  const departments = useMemo(
    () => departmentsQuery.data ?? [],
    [departmentsQuery.data],
  );
  const selectedDeptId =
    departmentId || (departments.length === 1 ? departments[0]!.id : "");

  const createMutation = useMutation({
    mutationFn: adminApi.createClass,
    onSuccess: (created) => {
      setCode("");
      setName("");
      setFeedback({
        tone: "success",
        title: "Class created",
        message: `${created.code} (${created.name}) was created in ${created.departmentCode}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "classes"] });
    },
    onError: (err) => {
      setFeedback({
        tone: "danger",
        title: "Could not create class",
        message: err instanceof Error ? err.message : "Request failed.",
      });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (vars: { readonly id: string; readonly isActive: boolean }) =>
      adminApi.updateClass(vars.id, { isActive: vars.isActive }),
    onSuccess: (updated) => {
      setFeedback({
        tone: "success",
        title: "Class updated",
        message: `${updated.code} is now ${updated.isActive ? "Active" : "Inactive"}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "classes"] });
    },
    onError: (err) => {
      setFeedback({
        tone: "danger",
        title: "Could not update class",
        message: err instanceof Error ? err.message : "Request failed.",
      });
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (createMutation.isPending) return;
    const cleanCode = code.trim().toUpperCase();
    const semNum = Number(semester);
    if (!selectedDeptId) {
      setFeedback({
        tone: "danger",
        title: "Select department",
        message: "Choose a department.",
      });
      return;
    }
    if (!/^[A-Z0-9-]{2,48}$/.test(cleanCode)) {
      setFeedback({
        tone: "danger",
        title: "Invalid code",
        message: "Class code must be 2–48 uppercase alphanumeric/hyphen chars.",
      });
      return;
    }
    if (
      name.trim().length < 2 ||
      academicBatch.trim().length < 2 ||
      semNum < 1 ||
      semNum > 12
    ) {
      setFeedback({
        tone: "danger",
        title: "Invalid class fields",
        message: "Provide a valid class name, batch, and semester (1–12).",
      });
      return;
    }
    setFeedback(null);
    createMutation.mutate({
      departmentId: selectedDeptId,
      code: cleanCode,
      name: name.trim(),
      academicBatch: academicBatch.trim(),
      semester: semNum,
    });
  };

  return (
    <div
      data-testid="classes-page"
      style={{ display: "flex", flexDirection: "column", gap: 20 }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h1 style={{ margin: "0 0 4px", fontSize: 24 }}>
            Classes & Sections
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: 14,
              color: "var(--hc-text-secondary)",
            }}
          >
            Manage academic classes and student section cohorts.
          </p>
        </div>
        <select
          aria-label="Filter by department"
          className="hc-select"
          style={{ width: 240 }}
          value={filterDeptId}
          onChange={(e) => setFilterDeptId(e.target.value)}
        >
          <option value="">All Visible Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>
      </div>

      {feedback ? (
        <Banner
          tone={feedback.tone}
          title={feedback.title}
          message={feedback.message}
          testId="class-feedback"
        />
      ) : null}

      {canWrite ? (
        <form
          onSubmit={handleCreate}
          className="hc-card"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: 12,
            alignItems: "end",
          }}
        >
          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <span>Department</span>
            <select
              data-testid="class-dept-select"
              className="hc-select"
              value={selectedDeptId}
              onChange={(e) => setDepartmentId(e.target.value)}
              disabled={createMutation.isPending}
            >
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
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
            <span>Class Code</span>
            <input
              data-testid="class-code-input"
              className="hc-input"
              placeholder="e.g. CSE-A"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={createMutation.isPending}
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
            <span>Name</span>
            <input
              data-testid="class-name-input"
              className="hc-input"
              placeholder="e.g. II CSE Section A"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={createMutation.isPending}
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
            <span>Batch</span>
            <input
              className="hc-input"
              value={academicBatch}
              onChange={(e) => setAcademicBatch(e.target.value)}
              disabled={createMutation.isPending}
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
            <span>Semester</span>
            <input
              className="hc-input"
              type="number"
              min={1}
              max={12}
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              disabled={createMutation.isPending}
            />
          </label>
          <button
            type="submit"
            data-testid="class-create-btn"
            className="hc-btn hc-btn-primary"
            disabled={createMutation.isPending}
          >
            {createMutation.isPending ? "Saving..." : "Add Class"}
          </button>
        </form>
      ) : null}

      <div className="hc-card hc-table-wrap">
        {classesQuery.isLoading ? (
          <div>Loading classes...</div>
        ) : classesQuery.error ? (
          <Banner
            tone="danger"
            title="Failed to load classes"
            message={
              classesQuery.error instanceof Error
                ? classesQuery.error.message
                : "Error"
            }
          />
        ) : (
          <table className="hc-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Department</th>
                <th>Batch / Sem</th>
                <th>Status</th>
                {canWrite ? <th>Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {(classesQuery.data ?? []).map((cls) => (
                <tr key={cls.id}>
                  <td style={{ fontWeight: 700 }}>{cls.code}</td>
                  <td>{cls.name}</td>
                  <td>{cls.departmentCode}</td>
                  <td>
                    {cls.academicBatch} · Sem {cls.semester}
                  </td>
                  <td>
                    <StatusPill
                      label={cls.isActive ? "Active" : "Inactive"}
                      tone={cls.isActive ? "success" : "warning"}
                    />
                  </td>
                  {canWrite ? (
                    <td>
                      <button
                        type="button"
                        className="hc-btn hc-btn-ghost"
                        disabled={toggleMutation.isPending}
                        onClick={() =>
                          toggleMutation.mutate({
                            id: cls.id,
                            isActive: !cls.isActive,
                          })
                        }
                      >
                        {cls.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
