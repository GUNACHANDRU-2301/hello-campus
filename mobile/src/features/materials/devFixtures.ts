import type { SelectOption } from '../../components';
import type { MaterialItemModel } from '../../repositories/types';

export const MATERIALS_DEV_SAMPLE_MARKER = 'MATERIALS_DEV_SAMPLE_MARKER';

export interface MaterialsSamplePayload {
  readonly materials: readonly MaterialItemModel[];
  readonly courseOptions: readonly SelectOption<string>[];
}

function hoursAgoIso(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();
}

/**
 * Returns dev-only generic Materials sample data ONLY when `__DEV__` is true.
 * Excluded from release bundles via guarded require.
 */
export function getDevMaterialsSample(): MaterialsSamplePayload | null {
  if (!__DEV__) {
    return null;
  }

  const courseOptions: readonly SelectOption<string>[] = [
    { label: 'SUB101 · Subject A', value: 'SUB101', subtitle: 'Sample Course A' },
    { label: 'SUB102 · Subject B', value: 'SUB102', subtitle: 'Sample Course B' },
    { label: 'SUB103 · Subject C Lab', value: 'SUB103', subtitle: 'Sample Lab Course' },
    { label: 'SUB104 · Subject D', value: 'SUB104', subtitle: 'Sample Course D' },
  ];

  const materials: readonly MaterialItemModel[] = [
    {
      id: `${MATERIALS_DEV_SAMPLE_MARKER}-m1`,
      courseCode: 'SUB101',
      courseTitle: 'Subject A',
      title: 'Sample Unit 3 Lecture Notes',
      fileType: 'pdf',
      sizeLabel: '1.8 MB',
      uploadedAtIso: hoursAgoIso(3),
      downloadUrl: 'https://example.invalid/sample/unit-3-notes.pdf',
    },
    {
      id: `${MATERIALS_DEV_SAMPLE_MARKER}-m2`,
      courseCode: 'SUB102',
      courseTitle: 'Subject B',
      title: 'Sample Architecture Slides',
      fileType: 'slides',
      sizeLabel: '3.4 MB',
      uploadedAtIso: hoursAgoIso(18),
      downloadUrl: 'https://example.invalid/sample/architecture-slides.pptx',
    },
    {
      id: `${MATERIALS_DEV_SAMPLE_MARKER}-m3`,
      courseCode: 'SUB103',
      courseTitle: 'Subject C Lab',
      title: 'Sample Lab Dataset Sheet',
      fileType: 'sheet',
      sizeLabel: '620 KB',
      uploadedAtIso: hoursAgoIso(42),
      downloadUrl: 'https://example.invalid/sample/lab-dataset.xlsx',
    },
    {
      id: `${MATERIALS_DEV_SAMPLE_MARKER}-m4`,
      courseCode: 'SUB101',
      courseTitle: 'Subject A',
      title: 'Sample Problem Set Document',
      fileType: 'doc',
      sizeLabel: '410 KB',
      uploadedAtIso: hoursAgoIso(72),
      downloadUrl: 'https://example.invalid/sample/problem-set.docx',
    },
    {
      id: `${MATERIALS_DEV_SAMPLE_MARKER}-m5`,
      courseCode: 'SUB104',
      courseTitle: 'Subject D',
      title: 'Sample Reference Documentation Link',
      fileType: 'link',
      sizeLabel: 'External link',
      uploadedAtIso: hoursAgoIso(120),
      downloadUrl: 'https://example.invalid/sample/reference-docs',
    },
  ];

  return { materials, courseOptions };
}
