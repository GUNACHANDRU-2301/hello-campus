import type { ClassSectionDto } from "../api/types";
import type { DataTableColumn } from "./DataTable";
import { StatusPill } from "./Feedback";

export const CLASS_COLUMNS: readonly DataTableColumn<ClassSectionDto>[] = [
  {
    key: "code",
    label: "Code",
    sortValue: (c) => c.code,
    render: (c) => <strong>{c.code}</strong>,
  },
  {
    key: "name",
    label: "Name",
    sortValue: (c) => c.name,
    render: (c) => c.name,
  },
  {
    key: "department",
    label: "Department",
    sortValue: (c) => c.departmentCode,
    render: (c) => c.departmentCode,
  },
  {
    key: "semester",
    label: "Batch / Sem",
    sortValue: (c) => c.semester,
    render: (c) => `${c.academicBatch} · Sem ${c.semester}`,
  },
  {
    key: "status",
    label: "Status",
    sortValue: (c) => (c.isActive ? 1 : 0),
    render: (c) => (
      <StatusPill
        label={c.isActive ? "Active" : "Inactive"}
        tone={c.isActive ? "success" : "warning"}
      />
    ),
  },
];
