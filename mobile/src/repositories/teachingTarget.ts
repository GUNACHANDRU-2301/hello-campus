export interface FacultyTeachingTarget {
  readonly classId: string;
  readonly subjectTitle: string;
}

export function encodeFacultyTeachingTarget(target: FacultyTeachingTarget): string {
  return `${target.classId}::${encodeURIComponent(target.subjectTitle)}`;
}

export function parseFacultyTeachingTarget(value: string): FacultyTeachingTarget | null {
  const separator = value.indexOf('::');
  if (separator < 0) return null;
  const classId = value.slice(0, separator);
  const subjectTitle = decodeURIComponent(value.slice(separator + 2));
  return classId && subjectTitle ? { classId, subjectTitle } : null;
}
