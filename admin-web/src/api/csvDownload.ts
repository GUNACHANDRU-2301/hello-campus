import type { GeneratedFacultyCredentialDto } from "../api/types";

function escapeCsvExportCell(value: string): string {
  const safe = /^\s*[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r']/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function buildGeneratedCredentialsCsv(
  rows: readonly GeneratedFacultyCredentialDto[],
): string {
  const header = [
    "rowNumber",
    "fullName",
    "staffId",
    "email",
    "temporaryPassword",
  ];
  const lines = rows.map((r) =>
    [String(r.rowNumber), r.fullName, r.staffId, r.email, r.temporaryPassword]
      .map(escapeCsvExportCell)
      .join(","),
  );
  return `${[header.join(","), ...lines].join("\r\n")}\r\n`;
}
