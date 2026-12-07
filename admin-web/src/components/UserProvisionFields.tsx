import type {
  ClassSectionDto,
  CreateUserPayload,
  DepartmentDto,
} from "../api/types";

export function StudentProvisionFields({
  rollNumber,
  setRollNumber,
  dateOfBirth,
  setDateOfBirth,
  activeDeptId,
  onDeptChange,
  classId,
  setClassId,
  departments,
  classesForDept,
  isPending,
}: {
  readonly rollNumber: string;
  readonly setRollNumber: (v: string) => void;
  readonly dateOfBirth: string;
  readonly setDateOfBirth: (v: string) => void;
  readonly activeDeptId: string;
  readonly onDeptChange: (id: string) => void;
  readonly classId: string;
  readonly setClassId: (v: string) => void;
  readonly departments: readonly DepartmentDto[];
  readonly classesForDept: readonly ClassSectionDto[];
  readonly isPending: boolean;
}) {
  return (
    <div className="hc-grid-fields">
      <label className="hc-field">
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
      <label className="hc-field">
        <span>Date of Birth (Initial DDMMYYYY)</span>
        <input
          data-testid="provision-dob"
          className="hc-input"
          type="date"
          value={dateOfBirth}
          onChange={(e) => setDateOfBirth(e.target.value)}
          disabled={isPending}
        />
      </label>
      <label className="hc-field">
        <span>Department</span>
        <select
          data-testid="provision-student-dept"
          className="hc-select"
          value={activeDeptId}
          onChange={(e) => onDeptChange(e.target.value)}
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
      <label className="hc-field">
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
  );
}

export function StaffProvisionFields({
  accountType,
  staffId,
  setStaffId,
  initials,
  setInitials,
  designation,
  setDesignation,
  activeDeptId,
  setDepartmentId,
  tempPassword,
  setTempPassword,
  departments,
  activeFacultyDepts,
  toggleFacultyDept,
  isPending,
}: {
  readonly accountType: CreateUserPayload["accountType"];
  readonly staffId: string;
  readonly setStaffId: (v: string) => void;
  readonly initials: string;
  readonly setInitials: (v: string) => void;
  readonly designation: string;
  readonly setDesignation: (v: string) => void;
  readonly activeDeptId: string;
  readonly setDepartmentId: (v: string) => void;
  readonly tempPassword: string;
  readonly setTempPassword: (v: string) => void;
  readonly departments: readonly DepartmentDto[];
  readonly activeFacultyDepts: readonly string[];
  readonly toggleFacultyDept: (id: string) => void;
  readonly isPending: boolean;
}) {
  return (
    <>
      <div className="hc-grid-fields">
        {accountType === "FACULTY" ? (
          <>
            <label className="hc-field">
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
            <label className="hc-field">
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
            <label className="hc-field">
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
          <label className="hc-field">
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

        <label className="hc-field">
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

      {accountType === "FACULTY" ? (
        <div className="hc-row">
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            Faculty Departments:
          </span>
          {departments.map((d) => (
            <label
              key={d.id}
              className="hc-row"
              style={{ gap: 6, fontSize: 13 }}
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
    </>
  );
}
