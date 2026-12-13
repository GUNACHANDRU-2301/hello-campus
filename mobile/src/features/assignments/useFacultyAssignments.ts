import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';

import { type PickedFileInfo, type SelectOption, useToast } from '../../components';
import { BackendNotConnectedError } from '../../repositories/authRepository';
import { defaultAssignmentRepository } from '../../repositories/campusRepositories';
import type {
  AssignmentItem,
  AssignmentRepository,
  FacultyRepository,
  FacultySubmissionItem,
} from '../../repositories/types';
import { encodeFacultyTeachingTarget, parseFacultyTeachingTarget } from '../../repositories/teachingTarget';
import { useUiStore } from '../../store/uiStore';
import { pickDocumentFile } from '../shared/documentPicker';
import { useAssignmentComments } from './useAssignmentComments';

export type FacultyAssignmentTabMode = 'create' | 'submissions';

export interface UseFacultyAssignmentsOptions {
  readonly assignmentRepository?: AssignmentRepository;
  readonly facultyRepository?: FacultyRepository;
  readonly onPickFile?: () => Promise<PickedFileInfo | null>;
  readonly initialMode?: FacultyAssignmentTabMode;
}

interface LoadedFacultyAssignments {
  readonly classOptions: readonly SelectOption<string>[];
  readonly assignments: readonly AssignmentItem[];
}

/** Coordinates Faculty assignment creation form, submission review list, and comments. */
export function useFacultyAssignments({
  assignmentRepository = defaultAssignmentRepository,
  facultyRepository,
  onPickFile,
  initialMode,
}: UseFacultyAssignmentsOptions = {}) {
  const devSampleEnabled = useUiStore((s) => s.devSampleDataEnabled);
  const isSampleActive = __DEV__ && devSampleEnabled;
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [tabMode, setTabMode] = useState<FacultyAssignmentTabMode>(
    initialMode ?? 'submissions'
  );
  const [prevInitialMode, setPrevInitialMode] = useState(initialMode);
  if (initialMode !== prevInitialMode) {
    setPrevInitialMode(initialMode);
    if (initialMode) setTabMode(initialMode);
  }
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [classOrCourseCode, setClassOrCourseCode] = useState('');
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 3 * 24 * 60 * 60 * 1000));
  const [attachment, setAttachment] = useState<PickedFileInfo | null>(null);
  const [formErrors, setFormErrors] = useState<{
    title?: string;
    description?: string;
    classOrCourseCode?: string;
  }>({});
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);
  const isCreatingRef = useRef(false);

  const listQuery = useQuery<LoadedFacultyAssignments>({
    queryKey: ['assignments', 'faculty', isSampleActive ? 'dev-sample' : 'live'],
    queryFn: async () => {
      if (__DEV__ && isSampleActive) {
        const fixtures = require('./devFixtures') as typeof import('./devFixtures');
        const sample = fixtures.getDevFacultyAssignmentsSample();
        if (sample) return { classOptions: sample.classOptions, assignments: sample.assignments };
      }

      const assignments = await assignmentRepository.listAssignments();
      let classOptions: readonly SelectOption<string>[] =
        assignmentRepository.listCourseOptions
          ? await assignmentRepository.listCourseOptions()
          : [];
      if (classOptions.length === 0 && facultyRepository) {
        const schedule = await facultyRepository.getTodaySchedule();
        const unique = new Map<string, SelectOption<string>>();
        for (const slot of schedule.classes) {
          if (!slot.classId || !slot.classCode) continue;
          const subjectTitle = (slot.subject ?? slot.courseTitle).trim();
          const value = encodeFacultyTeachingTarget({ classId: slot.classId, subjectTitle });
          if (!subjectTitle) continue;
          unique.set(value, {
            label: `${subjectTitle} · ${slot.classCode}`,
            value,
          });
        }
        classOptions = Array.from(unique.values());
      }
      return { classOptions, assignments };
    },
  });

  const assignments = useMemo(
    () => listQuery.data?.assignments ?? [],
    [listQuery.data?.assignments]
  );
  const classOptions = useMemo(
    () => listQuery.data?.classOptions ?? [],
    [listQuery.data?.classOptions]
  );
  const activeAssignmentId = selectedAssignmentId ?? assignments[0]?.id ?? '';

  const submissionsQuery = useQuery<readonly FacultySubmissionItem[]>({
    queryKey: [
      'assignments',
      'submissions',
      activeAssignmentId,
      isSampleActive ? 'dev-sample' : 'live',
    ],
    enabled: Boolean(activeAssignmentId),
    queryFn: async () => {
      if (!activeAssignmentId) return [];
      if (__DEV__ && isSampleActive) {
        const fixtures = require('./devFixtures') as typeof import('./devFixtures');
        const sample = fixtures.getDevFacultyAssignmentsSample();
        if (sample) return sample.submissionsByAssignment[activeAssignmentId] ?? [];
      }
      return assignmentRepository.listSubmissions
        ? assignmentRepository.listSubmissions(activeAssignmentId)
        : [];
    },
  });

  const commentState = useAssignmentComments({
    scopeKey: 'faculty',
    assignmentId: activeAssignmentId,
    isSampleActive,
    repository: assignmentRepository,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!assignmentRepository.createAssignment) {
        throw new BackendNotConnectedError();
      }
      const target = parseFacultyTeachingTarget(classOrCourseCode);
      return assignmentRepository.createAssignment({
        title: title.trim(),
        description: description.trim(),
        dueAtIso: dueDate.toISOString(),
        ...(target ?? { classOrCourseCode }),
        attachment,
      });
    },
    onSuccess: (created) => {
      isCreatingRef.current = false;
      queryClient.setQueryData<LoadedFacultyAssignments>(
        ['assignments', 'faculty', isSampleActive ? 'dev-sample' : 'live'],
        (prev) => ({
          classOptions: prev?.classOptions ?? classOptions,
          assignments: [created, ...(prev?.assignments ?? [])],
        })
      );
      setTitle('');
      setDescription('');
      setClassOrCourseCode('');
      setAttachment(null);
      setCreateError(null);
      const msg = `Published "${created.title}".`;
      setCreateSuccess(msg);
      showToast({ tone: 'success', message: msg });
    },
    onError: (err) => {
      isCreatingRef.current = false;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not publish assignment.';
      setCreateError(msg);
      setCreateSuccess(null);
      showToast({ tone: 'danger', message: msg });
    },
  });

  const handlePickFile = async () => {
    const picked = onPickFile ? await onPickFile() : await pickDocumentFile();
    if (picked) setAttachment(picked);
  };
  const submitCreate = () => {
    if (isCreatingRef.current || createMutation.isPending) return;
    const errors: { title?: string; description?: string; classOrCourseCode?: string } = {};
    if (!title.trim()) errors.title = 'Enter an assignment title.';
    if (!description.trim()) errors.description = 'Enter task instructions.';
    if (!classOrCourseCode) errors.classOrCourseCode = 'Select a class or course.';
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;
    isCreatingRef.current = true;
    setCreateError(null);
    setCreateSuccess(null);
    createMutation.mutate();
  };
  const errorMessage =
    listQuery.error instanceof Error && listQuery.error.message
      ? listQuery.error.message
      : 'Unable to reach assignments service.';

  return {
    tabMode,
    setTabMode,
    classOptions,
    assignments,
    activeAssignmentId,
    selectAssignment: setSelectedAssignmentId,
    submissions: submissionsQuery.data ?? [],
    isSubmissionsLoading: submissionsQuery.isLoading,
    ...commentState,
    title,
    setTitle: (val: string) => {
      setTitle(val);
      if (formErrors.title) setFormErrors((p) => ({ ...p, title: undefined }));
    },
    description,
    setDescription: (val: string) => {
      setDescription(val);
      if (formErrors.description) setFormErrors((p) => ({ ...p, description: undefined }));
    },
    classOrCourseCode,
    setClassOrCourseCode: (val: string) => {
      setClassOrCourseCode(val);
      if (formErrors.classOrCourseCode)
        setFormErrors((p) => ({ ...p, classOrCourseCode: undefined }));
    },
    dueDate,
    setDueDate,
    attachment,
    pickAttachment: handlePickFile,
    clearAttachment: () => setAttachment(null),
    formErrors,
    submitCreate,
    isCreating: createMutation.isPending,
    createError,
    createSuccess,
    isSampleActive,
    isLoading: listQuery.isLoading,
    isRefetching: listQuery.isRefetching && !listQuery.isLoading,
    isError: listQuery.isError,
    errorMessage,
    isEmpty: Boolean(listQuery.data && listQuery.data.assignments.length === 0),
    refetch: listQuery.refetch,
  };
}
