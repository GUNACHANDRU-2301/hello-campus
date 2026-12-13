import React from 'react';

import {
  Banner,
  Button,
  Card,
  DatePicker,
  FilePicker,
  type PickedFileInfo,
  SectionHeader,
  Select,
  type SelectOption,
  Text,
  TextInput,
  VStack,
} from '../../components';

export interface FacultyAssignmentFormProps {
  readonly classOptions: readonly SelectOption<string>[];
  readonly title: string;
  readonly description: string;
  readonly classOrCourseCode: string;
  readonly dueDate: Date;
  readonly attachment: PickedFileInfo | null;
  readonly errors: {
    readonly title?: string;
    readonly description?: string;
    readonly classOrCourseCode?: string;
  };
  readonly isSubmitting: boolean;
  readonly createError: string | null;
  readonly createSuccess: string | null;
  readonly onChangeTitle: (value: string) => void;
  readonly onChangeDescription: (value: string) => void;
  readonly onChangeClass: (value: string) => void;
  readonly onChangeDueDate: (date: Date) => void;
  readonly onPickAttachment: () => void;
  readonly onClearAttachment: () => void;
  readonly onSubmit: () => void;
}

/** Faculty Create Assignment form (title, description, class, due date, attachment). */
export function FacultyAssignmentForm({
  classOptions,
  title,
  description,
  classOrCourseCode,
  dueDate,
  attachment,
  errors,
  isSubmitting,
  createError,
  createSuccess,
  onChangeTitle,
  onChangeDescription,
  onChangeClass,
  onChangeDueDate,
  onPickAttachment,
  onClearAttachment,
  onSubmit,
}: FacultyAssignmentFormProps) {
  return (
    <VStack gap={16} testID="faculty-assignment-form">
      <SectionHeader title="Create Assignment" subtitle="Assign work to a class batch" />

      <Card variant="elevated" padding={16}>
        <VStack gap={12}>
          <Select<string>
            testID="faculty-assignment-class-select"
            label="Class / Course"
            placeholder="Select class batch"
            value={classOrCourseCode || undefined}
            options={classOptions}
            onChange={onChangeClass}
            error={errors.classOrCourseCode}
            disabled={isSubmitting || classOptions.length === 0}
          />
          {classOptions.length === 0 ? (
            <Text variant="caption" tone="secondary">
              No published teaching subjects are available to assign.
            </Text>
          ) : null}

          <TextInput
            testID="faculty-assignment-title-input"
            label="Title"
            placeholder="e.g. Lab Exercise 4"
            value={title}
            onChangeText={onChangeTitle}
            error={errors.title}
            editable={!isSubmitting}
          />

          <TextInput
            testID="faculty-assignment-desc-input"
            label="Instructions"
            placeholder="Describe deliverables and grading criteria..."
            value={description}
            onChangeText={onChangeDescription}
            error={errors.description}
            multiline
            editable={!isSubmitting}
          />

          <DatePicker
            testID="faculty-assignment-due-picker"
            label="Due Date"
            value={dueDate}
            onChange={onChangeDueDate}
            disabled={isSubmitting}
          />

          <FilePicker
            testID="faculty-assignment-file-picker"
            label="Attachment (optional)"
            placeholder="Attach reference brief or rubric"
            selectedFile={attachment}
            onPick={onPickAttachment}
            onClear={onClearAttachment}
            disabled={isSubmitting}
          />

          {createError ? (
            <Banner
              testID="faculty-create-error"
              tone="danger"
              title="Could not publish assignment"
              message={createError}
            />
          ) : null}

          {createSuccess ? (
            <Banner
              testID="faculty-create-success"
              tone="success"
              title="Assignment published"
              message={createSuccess}
            />
          ) : null}

          <Button
            testID="publish-assignment-btn"
            variant="primary"
            label="Publish Assignment"
            loading={isSubmitting}
            disabled={isSubmitting}
            onPress={onSubmit}
          />
        </VStack>
      </Card>
    </VStack>
  );
}
