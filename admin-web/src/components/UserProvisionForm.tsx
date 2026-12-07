import React, { useState } from "react";

import type {
  ClassSectionDto,
  CreateUserPayload,
  DepartmentDto,
} from "../api/types";
import { validateUserProvision } from "../api/userValidation";
import { useAuth } from "../auth/AuthContext";
import { isCampusWideAdmin } from "../auth/roleUtils";
import { Banner } from "./Feedback";
import {
  StaffProvisionFields,
  StudentProvisionFields,
} from "./UserProvisionFields";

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
    const result = validateUserProvision({
      accountType,
      email,
      fullName,
      rollNumber,
      dateOfBirth,
      activeDeptId,
      classId,
      staffId,
      initials,
      designation,
      activeFacultyDepts,
      tempPassword,
    });
    if (result.error || !result.payload) {
      setFormError(result.error ?? "Invalid details");
      return;
    }
    setFormError(null);
    onSubmitPayload(result.payload);
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="provision-user-form"
      className="hc-form"
    >
      {formError ? (
        <Banner
          tone="danger"
          title="Check user details"
          message={formError}
          testId="provision-validation-error"
        />
      ) : null}

      <div className="hc-grid-fields">
        <label className="hc-field">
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

        <label className="hc-field">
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

        <label className="hc-field">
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
        <StudentProvisionFields
          rollNumber={rollNumber}
          setRollNumber={setRollNumber}
          dateOfBirth={dateOfBirth}
          setDateOfBirth={setDateOfBirth}
          activeDeptId={activeDeptId}
          onDeptChange={(id) => {
            setDepartmentId(id);
            setClassId("");
          }}
          classId={classId}
          setClassId={setClassId}
          departments={departments}
          classesForDept={classesForDept}
          isPending={isPending}
        />
      ) : (
        <StaffProvisionFields
          accountType={accountType}
          staffId={staffId}
          setStaffId={setStaffId}
          initials={initials}
          setInitials={setInitials}
          designation={designation}
          setDesignation={setDesignation}
          activeDeptId={activeDeptId}
          setDepartmentId={setDepartmentId}
          tempPassword={tempPassword}
          setTempPassword={setTempPassword}
          departments={departments}
          activeFacultyDepts={activeFacultyDepts}
          toggleFacultyDept={toggleFacultyDept}
          isPending={isPending}
        />
      )}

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
