import React from 'react';

import {
  Banner,
  Button,
  Card,
  FilePicker,
  type PickedFileInfo,
  SectionHeader,
  Select,
  type SelectOption,
  TextInput,
  Text,
  VStack,
} from '../../components';

export interface FacultyMaterialUploadFormProps {
  readonly courseOptions: readonly SelectOption<string>[];
  readonly title: string;
  readonly courseCode: string;
  readonly file: PickedFileInfo | null;
  readonly errors: {
    readonly title?: string;
    readonly courseCode?: string;
    readonly file?: string;
  };
  readonly isSubmitting: boolean;
  readonly uploadError: string | null;
  readonly uploadSuccess: string | null;
  readonly onChangeTitle: (value: string) => void;
  readonly onChangeCourseCode: (value: string) => void;
  readonly onPickFile: () => void;
  readonly onClearFile: () => void;
  readonly onSubmit: () => void;
}

/** Faculty upload shell for course materials (title, subject, file via document picker). */
export function FacultyMaterialUploadForm({
  courseOptions,
  title,
  courseCode,
  file,
  errors,
  isSubmitting,
  uploadError,
  uploadSuccess,
  onChangeTitle,
  onChangeCourseCode,
  onPickFile,
  onClearFile,
  onSubmit,
}: FacultyMaterialUploadFormProps) {
  return (
    <VStack gap={16} testID="faculty-material-upload-form">
      <SectionHeader title="Upload Material" subtitle="Share notes, slides, or sheets by subject" />

      <Card variant="elevated" padding={16}>
        <VStack gap={12}>
          <Select<string>
            testID="faculty-material-subject-select"
            label="Subject / Course"
            placeholder="Select subject"
            value={courseCode || undefined}
            options={courseOptions}
            onChange={onChangeCourseCode}
            error={errors.courseCode}
            disabled={isSubmitting || courseOptions.length === 0}
          />
          {courseOptions.length === 0 ? (
            <Text variant="caption" tone="secondary">
              No published teaching subjects are available to upload materials for.
            </Text>
          ) : null}

          <TextInput
            testID="faculty-material-title-input"
            label="Material Title"
            placeholder="e.g. Unit 4 Lecture Notes"
            value={title}
            onChangeText={onChangeTitle}
            error={errors.title}
            editable={!isSubmitting}
          />

          <FilePicker
            testID="faculty-material-file-picker"
            label="Resource File"
            placeholder="Tap to choose PDF, slides, doc, or sheet"
            selectedFile={file}
            onPick={onPickFile}
            onClear={onClearFile}
            error={errors.file}
            disabled={isSubmitting}
          />

          {uploadError ? (
            <Banner
              testID="faculty-material-upload-error"
              tone="danger"
              title="Could not upload material"
              message={uploadError}
            />
          ) : null}

          {uploadSuccess ? (
            <Banner
              testID="faculty-material-upload-success"
              tone="success"
              title="Material uploaded"
              message={uploadSuccess}
            />
          ) : null}

          <Button
            testID="upload-material-btn"
            variant="primary"
            label="Upload Material"
            loading={isSubmitting}
            disabled={isSubmitting}
            onPress={onSubmit}
          />
        </VStack>
      </Card>
    </VStack>
  );
}
