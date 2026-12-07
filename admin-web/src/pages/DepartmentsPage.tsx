import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";

import { adminApi } from "../api/endpoints";
import type { DepartmentDto } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { isCampusWideAdmin } from "../auth/roleUtils";
import { Banner, StatusPill } from "../components/Feedback";

export function DepartmentsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canWrite =
    isCampusWideAdmin(user) && user?.permissions.includes("departments:write");

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger";
    title: string;
    message: string;
  } | null>(null);

  const listQuery = useQuery({
    queryKey: ["admin", "departments"],
    queryFn: adminApi.listDepartments,
  });

  const createMutation = useMutation({
    mutationFn: (input: { readonly code: string; readonly name: string }) =>
      adminApi.createDepartment(input),
    onSuccess: (created) => {
      setCode("");
      setName("");
      setFeedback({
        tone: "success",
        title: "Department created",
        message: `${created.code} (${created.name}) was saved by the server.`,
      });
      void queryClient.invalidateQueries({
        queryKey: ["admin", "departments"],
      });
    },
    onError: (err) => {
      setFeedback({
        tone: "danger",
        title: "Could not create department",
        message: err instanceof Error ? err.message : "Request failed.",
      });
    },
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
      setEditingId(null);
      setFeedback({
        tone: "success",
        title: "Department updated",
        message: `${updated.code} saved cleanly.`,
      });
      void queryClient.invalidateQueries({
        queryKey: ["admin", "departments"],
      });
    },
    onError: (err) => {
      setFeedback({
        tone: "danger",
        title: "Could not update department",
        message: err instanceof Error ? err.message : "Request failed.",
      });
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (createMutation.isPending) return;
    const cleanCode = code.trim().toUpperCase();
    const cleanName = name.trim();
    if (!/^[A-Z0-9-]{2,24}$/.test(cleanCode)) {
      setFeedback({
        tone: "danger",
        title: "Invalid code",
        message:
          "Department code must be 2–24 uppercase letters, numbers, or hyphens.",
      });
      return;
    }
    if (cleanName.length < 2) {
      setFeedback({
        tone: "danger",
        title: "Invalid name",
        message: "Enter at least 2 characters.",
      });
      return;
    }
    setFeedback(null);
    createMutation.mutate({ code: cleanCode, name: cleanName });
  };

  const startEdit = (dept: DepartmentDto) => {
    setEditingId(dept.id);
    setEditName(dept.name);
    setFeedback(null);
  };

  return (
    <div
      data-testid="departments-page"
      style={{ display: "flex", flexDirection: "column", gap: 20 }}
    >
      <div>
        <h1 style={{ margin: "0 0 4px", fontSize: 24 }}>Departments</h1>
        <p
          style={{ margin: 0, fontSize: 14, color: "var(--hc-text-secondary)" }}
        >
          {canWrite
            ? "Create and manage academic departments."
            : "Viewing your assigned department (read-only for HOD)."}
        </p>
      </div>

      {feedback ? (
        <Banner
          tone={feedback.tone}
          title={feedback.title}
          message={feedback.message}
          testId="dept-feedback"
        />
      ) : null}

      {canWrite ? (
        <form
          onSubmit={handleCreate}
          className="hc-card"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 2fr auto",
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
            <span>Code</span>
            <input
              data-testid="dept-code-input"
              className="hc-input"
              placeholder="e.g. CSE"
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
            <span>Department Name</span>
            <input
              data-testid="dept-name-input"
              className="hc-input"
              placeholder="e.g. Computer Science & Engineering"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={createMutation.isPending}
            />
          </label>
          <button
            type="submit"
            data-testid="dept-create-btn"
            className="hc-btn hc-btn-primary"
            disabled={createMutation.isPending}
          >
            {createMutation.isPending ? "Saving..." : "Add Department"}
          </button>
        </form>
      ) : null}

      <div className="hc-card hc-table-wrap">
        {listQuery.isLoading ? (
          <div>Loading departments...</div>
        ) : listQuery.error ? (
          <Banner
            tone="danger"
            title="Failed to load departments"
            message={
              listQuery.error instanceof Error
                ? listQuery.error.message
                : "Error"
            }
          />
        ) : (
          <table className="hc-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Status</th>
                {canWrite ? <th>Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {(listQuery.data ?? []).map((dept) => (
                <tr key={dept.id}>
                  <td style={{ fontWeight: 700 }}>{dept.code}</td>
                  <td>
                    {editingId === dept.id ? (
                      <div style={{ display: "flex", gap: 8 }}>
                        <input
                          className="hc-input"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                        />
                        <button
                          type="button"
                          className="hc-btn hc-btn-primary"
                          disabled={
                            updateMutation.isPending ||
                            editName.trim().length < 2
                          }
                          onClick={() =>
                            updateMutation.mutate({
                              id: dept.id,
                              name: editName.trim(),
                            })
                          }
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="hc-btn hc-btn-ghost"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      dept.name
                    )}
                  </td>
                  <td>
                    <StatusPill
                      label={dept.isActive ? "Active" : "Inactive"}
                      tone={dept.isActive ? "success" : "warning"}
                    />
                  </td>
                  {canWrite ? (
                    <td>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          className="hc-btn hc-btn-secondary"
                          onClick={() => startEdit(dept)}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          className="hc-btn hc-btn-ghost"
                          disabled={updateMutation.isPending}
                          onClick={() =>
                            updateMutation.mutate({
                              id: dept.id,
                              isActive: !dept.isActive,
                            })
                          }
                        >
                          {dept.isActive ? "Deactivate" : "Activate"}
                        </button>
                      </div>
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
