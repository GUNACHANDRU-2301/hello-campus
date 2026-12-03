export interface MaterialDto {
  readonly id: string;
  readonly classId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly title: string;
  readonly fileType: 'pdf' | 'slides' | 'doc' | 'sheet';
  readonly sizeLabel: string;
  readonly uploadedAtIso: string;
  readonly downloadUrl: string;
  readonly fileName: string;
}

export interface FacultyCourseTarget {
  readonly facultyId: string;
  readonly classId: string;
  readonly classCode: string;
  readonly departmentId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
}

export interface CreateMaterialTxInput {
  readonly classId: string;
  readonly facultyId: string;
  readonly actorUserId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly title: string;
  readonly fileType: 'pdf' | 'slides' | 'doc' | 'sheet';
  readonly originalName: string;
  readonly detectedMimeType: string;
  readonly extension: string;
  readonly storageProvider: string;
  readonly storageKey: string;
  readonly sizeBytes: number;
  readonly sha256: string;
}
