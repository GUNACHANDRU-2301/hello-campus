import type { CreateUserPayload } from "../api/types";

export function validateUserProvision(input: {
  readonly accountType: CreateUserPayload["accountType"];
  readonly email: string;
  readonly fullName: string;
  readonly rollNumber: string;
  readonly dateOfBirth: string;
  readonly activeDeptId: string;
  readonly classId: string;
  readonly staffId: string;
  readonly initials: string;
  readonly designation: string;
  readonly activeFacultyDepts: readonly string[];
  readonly tempPassword: string;
}): { readonly payload?: CreateUserPayload; readonly error?: string } {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.fullName.trim();
  if (!cleanEmail.includes("@") || cleanName.length < 2) {
    return { error: "Enter a valid full name and institutional email." };
  }
  if (input.accountType === "STUDENT") {
    if (
      input.rollNumber.trim().length < 2 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(input.dateOfBirth)
    ) {
      return {
        error:
          "Student requires register number and valid Date of Birth (YYYY-MM-DD).",
      };
    }
    if (!input.activeDeptId || !input.classId) {
      return { error: "Select both department and class for the student." };
    }
    return {
      payload: {
        accountType: "STUDENT",
        email: cleanEmail,
        fullName: cleanName,
        rollNumber: input.rollNumber.trim().toUpperCase(),
        dateOfBirth: input.dateOfBirth,
        departmentId: input.activeDeptId,
        classId: input.classId,
      },
    };
  }
  if (
    input.tempPassword.length < 8 ||
    !/[a-z]/.test(input.tempPassword) ||
    !/[A-Z]/.test(input.tempPassword) ||
    !/\d/.test(input.tempPassword)
  ) {
    return {
      error:
        "Temporary password must be 8+ characters with upper, lower, and a number.",
    };
  }
  if (input.accountType === "FACULTY") {
    if (
      input.staffId.trim().length < 2 ||
      input.initials.trim().length < 1 ||
      input.activeFacultyDepts.length === 0
    ) {
      return {
        error:
          "Faculty requires staff ID, initials, and at least one department.",
      };
    }
    return {
      payload: {
        accountType: "FACULTY",
        email: cleanEmail,
        fullName: cleanName,
        staffId: input.staffId.trim().toUpperCase(),
        initials: input.initials.trim().toUpperCase(),
        ...(input.designation.trim()
          ? { designation: input.designation.trim() }
          : {}),
        password: input.tempPassword,
        departmentIds: input.activeFacultyDepts,
      },
    };
  }
  if (input.accountType === "DEPARTMENT_ADMIN") {
    if (!input.activeDeptId) {
      return { error: "Select a department for the HOD account." };
    }
    return {
      payload: {
        accountType: "DEPARTMENT_ADMIN",
        email: cleanEmail,
        fullName: cleanName,
        password: input.tempPassword,
        departmentId: input.activeDeptId,
      },
    };
  }
  return {
    payload: {
      accountType: input.accountType,
      email: cleanEmail,
      fullName: cleanName,
      password: input.tempPassword,
    },
  };
}
