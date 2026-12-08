export type BulkAccountType = "STUDENT" | "FACULTY";

export interface BulkImportErrorDto {
  readonly rowNumber: number;
  readonly field?: string;
  readonly identifier?: string;
  readonly message: string;
}

export interface BulkImportPreviewRowDto {
  readonly rowNumber: number;
  readonly email: string;
  readonly fullName: string;
  readonly identifier: string;
  readonly departmentSummary: string;
  readonly classCode?: string;
}

export interface BulkImportPreviewDto {
  readonly dryRun: true;
  readonly accountType: BulkAccountType;
  readonly totalRows: number;
  readonly validCount: number;
  readonly errorCount: number;
  readonly errors: readonly BulkImportErrorDto[];
  readonly previewRows: readonly BulkImportPreviewRowDto[];
}

export interface GeneratedFacultyCredentialDto {
  readonly rowNumber: number;
  readonly email: string;
  readonly staffId: string;
  readonly fullName: string;
  readonly temporaryPassword: string;
}

export interface BulkImportCommitDto {
  readonly committed: true;
  readonly accountType: BulkAccountType;
  readonly importedCount: number;
  readonly skippedCount: number;
  readonly generatedPasswords: readonly GeneratedFacultyCredentialDto[];
}
