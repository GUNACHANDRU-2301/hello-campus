import React, { useState } from "react";

import type {
  ClassSectionDto,
  CreateUserPayload,
  DepartmentDto,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { isCampusWideAdmin } from "../auth/roleUtils";
import { Banner } from "./Feedback";

export function UserProvisionForm({
  departments,
  classes,
  isPending,
  onSubmitPayload,
}: {
  readonly departments: readonly DepartmentDto[];
  readonly classes: readonly ClassSectionDto[];
  readonly isPending: boolean;
  readonly onSubmitPayload: (payload: CreateUserPayload) => void;
}) {
  const { user } = useAuth();
  const campusWide = isCampusWideAdmin(user);
  const canSuperAdmin = Boolean(user?.roles.includes("SUPER_ADMIN"));

  const [accountType, setAccountType] =
    useState<CreateUserPayload["accountType"]>("STUDENT");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [classId, setClassId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [initials, setInitials] = useState("");
  const [designation, setDesignation] = useState("");
  const [facultyDeptIds, setFacultyDeptIds] = useState<readonly string[]>([]);
  const [tempPassword, setTempPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const activeDeptId =
    departmentId || (departments.length === 1 ? departments[0]!.id : "");
  const classesForDept = classes.filter((c) => c.departmentId === activeDeptId);
  const activeFacultyDepts =
    facultyDeptIds.length > 0
      ? facultyDeptIds
      : !campusWide && departments.length === 1
        ? [departments[0]!.id]
        : [];

  const toggleFacultyDept = (deptId: string) => {
    setFacultyDeptIds((prev) =>
      prev.includes(deptId)
        ? prev.filter((id) => id !== deptId)
        : [...prev, deptId],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();
    if (!cleanEmail.includes("@") || cleanName.length < 2) {
      setFormError("Enter a valid full name and institutional email.");
      return;
    }

    if (accountType === "STUDENT") {
      if (
        rollNumber.trim().length < 2 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)
      ) {
        setFormError(
          "Student requires register number and valid Date of Birth (YYYY-MM-DD).",
        );
        return;
      }
      if (!activeDeptId || !classId) {
        setFormError("Select both department and class for the student.");
        return;
      }
      setFormError(null);
      onSubmitPayload({
        accountType: "STUDENT",
        email: cleanEmail,
        fullName: cleanName,
        rollNumber: rollNumber.trim().toUpperCase(),
        dateOfBirth,
        departmentId: activeDeptId,
        classId,
      });
      return;
    }

    if (
      tempPassword.length < 8 ||
      !/[a-z]/.test(tempPassword) ||
      !/[A-Z]/.test(tempPassword) ||
      !/\d/.test(tempPassword)
    ) {
      setFormError(
        "Temporary password must be 8+ characters with upper, lower, and a number.",
      );
      return;
    }

    if (accountType === "FACULTY") {
      if (
        staffId.trim().length < 2 ||
        initials.trim().length < 1 ||
        activeFacultyDepts.length === 0
      ) {
        setFormError(
          "Faculty requires staff ID, initials, and at least one department.",
        );
        return;
      }
      setFormError(null);
      onSubmitPayload({
        accountType: "FACULTY",
        email: cleanEmail,
        fullName: cleanName,
        staffId: staffId.trim().toUpperCase(),
        initials: initials.trim().toUpperCase(),
        ...(designation.trim() ? { designation: designation.trim() } : {}),
        password: tempPassword,
        departmentIds: activeFacultyDepts,
      });
      return;
    }

    if (accountType === "DEPARTMENT_ADMIN") {
      if (!activeDeptId) {
        setFormError("Select a department for the HOD account.");
        return;
      }
      setFormError(null);
      onSubmitPayload({
        accountType: "DEPARTMENT_ADMIN",
        email: cleanEmail,
        fullName: cleanName,
        password: tempPassword,
        departmentId: activeDeptId,
      });
      return;
    }

    setFormError(null);
    onSubmitPayload({
      accountType,
      email: cleanEmail,
      fullName: cleanName,
      password: tempPassword,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="hc-card"
      data-testid="provision-user-form"
      style={{ display: "flex", flexDirection: "column", gap: 14 }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 16 }}>Provision User Account</h2>
        <span style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}>
          All new accounts require password change on first login.
        </span>
      </div>

      {formError ? (
        <Banner
          tone="danger"
          title="Check user details"
          message={formError}
          testId="provision-validation-error"
        />
      ) : null}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 12,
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
          <span>Account Type</span>
          <select
            data-testid="provision-account-type"
            className="hc-select"
            value={accountType}
            onChange={(e) => {
              setAccountType(
                e.target.value as CreateUserPayload["accountType"],
              );
              setFormError(null);
            }}
            disabled={isPending}
          >
            <option value="STUDENT">Student (Register No. + DOB)</option>
            <option value="FACULTY">Faculty / Staff (Temp Password)</option>
            {campusWide ? (
              <option value="DEPARTMENT_ADMIN">HOD (Department Admin)</option>
            ) : null}
            {campusWide ? (
              <option value="COLLEGE_ADMIN">College Admin</option>
            ) : null}
            {canSuperAdmin ? (
              <option value="SUPER_ADMIN">Super Admin</option>
            ) : null}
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
          <span>Full Name</span>
          <input
            data-testid="provision-fullname"
            className="hc-input"
            placeholder="e.g. Aarav Menon"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            disabled={isPending}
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
          <span>Institutional Email</span>
          <input
            data-testid="provision-email"
            className="hc-input"
            type="email"
            placeholder="user@campus.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isPending}
          />
        </label>
      </div>

      {accountType === "STUDENT" ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 12,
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
            <span>Register Number</span>
            <input
              data-testid="provision-roll-number"
              className="hc-input"
              placeholder="e.g. 26CSE042"
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
              disabled={isPending}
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
            <span>Date of Birth (Initial DDMMYYYY Password)</span>
            <input
              data-testid="provision-dob"
              className="hc-input"
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              disabled={isPending}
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
            <span>Department</span>
            <select
              data-testid="provision-student-dept"
              className="hc-select"
              value={activeDeptId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setClassId("");
              }}
              disabled={isPending}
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
            <span>Class</span>
            <select
              data-testid="provision-student-class"
              className="hc-select"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              disabled={isPending || !activeDeptId}
            >
              <option value="">Select class</option>
              {classesForDept.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 12,
          }}
        >
          {accountType === "FACULTY" ? (
            <>
              <label
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <span>Staff ID</span>
                <input
                  data-testid="provision-staff-id"
                  className="hc-input"
                  placeholder="e.g. FAC-CSE-09"
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  disabled={isPending}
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
                <span>Initials</span>
                <input
                  data-testid="provision-initials"
                  className="hc-input"
                  placeholder="e.g. AM"
                  value={initials}
                  onChange={(e) => setInitials(e.target.value)}
                  disabled={isPending}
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
                <span>Designation (Optional)</span>
                <input
                  className="hc-input"
                  placeholder="Assistant Professor"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  disabled={isPending}
                />
              </label>
            </>
          ) : null}

          {accountType === "DEPARTMENT_ADMIN" ? (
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
                className="hc-select"
                value={activeDeptId}
                onChange={(e) => setDepartmentId(e.target.value)}
                disabled={isPending}
              >
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <span>Temporary Password</span>
            <input
              data-testid="provision-temp-password"
              className="hc-input"
              type="password"
              placeholder="8+ chars (upper, lower, digit)"
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
              disabled={isPending}
            />
          </label>
        </div>
      )}

      {accountType === "FACULTY" ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 10,
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            Faculty Departments:
          </span>
          {departments.map((d) => (
            <label
              key={d.id}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 13,
              }}
            >
              <input
                type="checkbox"
                data-testid={`provision-fac-dept-${d.code}`}
                checked={activeFacultyDepts.includes(d.id)}
                onChange={() => toggleFacultyDept(d.id)}
                disabled={isPending}
              />
              <span>{d.code}</span>
            </label>
          ))}
        </div>
      ) : null}

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          type="submit"
          data-testid="provision-submit-btn"
          className="hc-btn hc-btn-primary"
          disabled={isPending}
        >
          {isPending ? "Creating Account..." : "Provision Account"}
        </button>
      </div>
    </form>
  );
}
