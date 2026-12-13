import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { type PickedFileInfo, type SelectOption, useToast } from '../../components';
import { BackendNotConnectedError } from '../../repositories/authRepository';
import { defaultMaterialRepository } from '../../repositories/campusRepositories';
import type { MaterialItemModel, MaterialRepository } from '../../repositories/types';
import { parseFacultyTeachingTarget } from '../../repositories/teachingTarget';
import { pickDocumentFile } from '../shared/documentPicker';

export interface LoadedMaterialsCache {
  readonly materials: readonly MaterialItemModel[];
  readonly courseOptions: readonly SelectOption<string>[];
}

export interface UseMaterialUploadOptions {
  readonly repository?: MaterialRepository;
  readonly queryKey: readonly unknown[];
  readonly fallbackCourseOptions: readonly SelectOption<string>[];
  readonly onPickFile?: () => Promise<PickedFileInfo | null>;
}

/** Coordinates Faculty Material upload validation, document picking, and repository mutation. */
export function useMaterialUpload({
  repository = defaultMaterialRepository,
  queryKey,
  fallbackCourseOptions,
  onPickFile,
}: UseMaterialUploadOptions) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCourseCode, setUploadCourseCode] = useState('');
  const [uploadFile, setUploadFile] = useState<PickedFileInfo | null>(null);
  const [formErrors, setFormErrors] = useState<{
    title?: string;
    courseCode?: string;
    file?: string;
  }>({});
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const isUploadingRef = useRef(false);

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!repository.uploadMaterial || !uploadFile) {
        throw new BackendNotConnectedError();
      }
      const target = parseFacultyTeachingTarget(uploadCourseCode);
      return repository.uploadMaterial({
        title: uploadTitle.trim(),
        ...(target ?? { courseCode: uploadCourseCode }),
        file: uploadFile,
      });
    },
    onSuccess: (created) => {
      isUploadingRef.current = false;
      queryClient.setQueryData<LoadedMaterialsCache>(queryKey, (prev) => ({
        courseOptions: prev?.courseOptions ?? fallbackCourseOptions,
        materials: [created, ...(prev?.materials ?? [])],
      }));
      setUploadTitle('');
      setUploadCourseCode('');
      setUploadFile(null);
      setUploadError(null);
      const msg = `Uploaded "${created.title}".`;
      setUploadSuccess(msg);
      showToast({ tone: 'success', message: msg });
    },
    onError: (err) => {
      isUploadingRef.current = false;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not upload material.';
      setUploadError(msg);
      setUploadSuccess(null);
      showToast({ tone: 'danger', message: msg });
    },
  });

  const pickUploadFile = async () => {
    const picked = onPickFile ? await onPickFile() : await pickDocumentFile();
    if (picked) {
      setUploadFile(picked);
      if (formErrors.file) setFormErrors((p) => ({ ...p, file: undefined }));
    }
  };

  const submitUpload = () => {
    if (isUploadingRef.current || uploadMutation.isPending) return;
    const nextErrors: { title?: string; courseCode?: string; file?: string } = {};
    if (!uploadTitle.trim()) nextErrors.title = 'Enter a material title.';
    if (!uploadCourseCode) nextErrors.courseCode = 'Select a subject.';
    if (!uploadFile) nextErrors.file = 'Attach a file using the document picker.';
    setFormErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    isUploadingRef.current = true;
    setUploadError(null);
    setUploadSuccess(null);
    uploadMutation.mutate();
  };

  return {
    uploadTitle,
    setUploadTitle: (val: string) => {
      setUploadTitle(val);
      if (formErrors.title) setFormErrors((p) => ({ ...p, title: undefined }));
    },
    uploadCourseCode,
    setUploadCourseCode: (val: string) => {
      setUploadCourseCode(val);
      if (formErrors.courseCode) setFormErrors((p) => ({ ...p, courseCode: undefined }));
    },
    uploadFile,
    pickUploadFile,
    clearUploadFile: () => setUploadFile(null),
    formErrors,
    submitUpload,
    isUploading: uploadMutation.isPending,
    uploadError,
    uploadSuccess,
  };
}
