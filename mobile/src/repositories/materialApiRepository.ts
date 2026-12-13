import { apiRequest } from '../api/apiClient';
import { appendPickedFileToFormData, downloadAndOpenAuthorizedFile } from '../api/fileTransfer';
import { fetchFacultyCourseOptions } from './assignmentApiRepository';
import type {
  MaterialItemModel,
  MaterialOpenResult,
  MaterialRepository,
  UploadMaterialInput,
} from './types';
import { parseFacultyTeachingTarget } from './teachingTarget';

interface BackendMaterialsListResponse {
  readonly materials: readonly MaterialItemModel[];
}

interface BackendSingleMaterialResponse {
  readonly material: MaterialItemModel;
}

/** Live Materials repository backed by Phase B4b endpoints + authorized file download. */
export const realMaterialRepository: MaterialRepository = {
  async listMaterials(courseCode?: string): Promise<readonly MaterialItemModel[]> {
    const query = courseCode ? `?courseCode=${encodeURIComponent(courseCode)}` : '';
    const res = await apiRequest<BackendMaterialsListResponse>(`/api/v1/materials${query}`);
    return res.materials;
  },

  openMaterial(material: MaterialItemModel): Promise<MaterialOpenResult> {
    const ext =
      material.fileType === 'slides'
        ? 'pptx'
        : material.fileType === 'sheet'
          ? 'xlsx'
          : material.fileType === 'doc'
            ? 'docx'
            : 'pdf';
    const fileNameHint = material.fileName ?? `${material.courseCode}_${material.title}.${ext}`;
    return downloadAndOpenAuthorizedFile(material.downloadUrl, fileNameHint, material.title);
  },

  async uploadMaterial(input: UploadMaterialInput): Promise<MaterialItemModel> {
    const formData = new FormData();
    formData.append('title', input.title);
    if (input.classId && input.subjectTitle) {
      formData.append('classId', input.classId);
      formData.append('subjectTitle', input.subjectTitle);
    } else {
      const selected = input.courseCode ?? '';
      const target = parseFacultyTeachingTarget(selected);
      if (target) {
        formData.append('classId', target.classId);
        formData.append('subjectTitle', target.subjectTitle);
      } else if (selected) {
        formData.append('courseCode', selected);
      }
    }
    appendPickedFileToFormData(formData, 'file', input.file);

    const res = await apiRequest<BackendSingleMaterialResponse>('/api/v1/materials', {
      method: 'POST',
      body: formData,
    });
    return res.material;
  },

  listCourseOptions: fetchFacultyCourseOptions,
};
