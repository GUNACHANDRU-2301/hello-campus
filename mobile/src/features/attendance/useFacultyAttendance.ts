import { useMutation, useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { useToast } from '../../components';
import { defaultAttendanceRepository } from '../../repositories/campusRepositories';
import type {
  AttendanceRepository,
  AttendanceStatus,
  FacultyRepository,
} from '../../repositories/types';
import { useUiStore } from '../../store/uiStore';
import {
  buildBaselineStatusMap,
  buildDraftStatusMap,
  fetchLiveFacultyAttendance,
  hasUnsavedAttendanceChanges,
  type LoadedFacultyAttendance,
  tallyAttendanceCounts,
} from './attendanceDraftHelpers';

export interface UseFacultyAttendanceOptions {
  readonly attendanceRepository?: AttendanceRepository;
  readonly facultyRepository?: FacultyRepository;
  readonly initialSessionId?: string;
}

/**
 * Coordinates Faculty roll-call loading, unsaved-changes tracking, bulk "All present",
 * and double-tap guarded submission via AttendanceRepository.
 */
export function useFacultyAttendance({
  attendanceRepository = defaultAttendanceRepository,
  facultyRepository,
  initialSessionId = '',
}: UseFacultyAttendanceOptions = {}) {
  const devSampleEnabled = useUiStore((s) => s.devSampleDataEnabled);
  const isSampleActive = __DEV__ && devSampleEnabled;
  const { showToast } = useToast();

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [savedBaselines, setSavedBaselines] = useState<
    Record<string, Record<string, AttendanceStatus>>
  >({});
  const [draftOverrides, setDraftOverrides] = useState<
    Record<string, Record<string, AttendanceStatus>>
  >({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const isSubmittingRef = useRef(false);

  const query = useQuery<LoadedFacultyAttendance>({
    queryKey: [
      'attendance',
      'faculty',
      initialSessionId,
      selectedSessionId,
      isSampleActive ? 'dev-sample' : 'live',
    ],
    queryFn: async () => {
      if (__DEV__ && isSampleActive) {
        // Guarded require inside __DEV__ lets Metro strip devFixtures from release bundles.
        const fixtures = require('./devFixtures') as typeof import('./devFixtures');
        const sample = fixtures.getDevFacultyAttendanceSample();
        if (sample) {
          const activeId = selectedSessionId ?? sample.sessions[0]?.sessionId ?? initialSessionId;
          return {
            sessions: sample.sessions,
            activeSessionId: activeId,
            editableUntilIso: sample.editableUntilIso,
            isSubmitted: sample.sessions.find((session) => session.sessionId === activeId)?.isSubmitted ?? false,
            isEditable: sample.sessions.find((session) => session.sessionId === activeId)?.isEditable ?? true,
            rows: sample.rostersBySession[activeId] ?? [],
          };
        }
      }

      return fetchLiveFacultyAttendance({
        attendanceRepository,
        facultyRepository,
        selectedSessionId,
        initialSessionId,
      });
    },
  });

  const rows = useMemo(() => query.data?.rows ?? [], [query.data?.rows]);
  const activeSessionId = query.data?.activeSessionId ?? '';

  const baselineStatuses = useMemo(
    () => buildBaselineStatusMap(rows, savedBaselines[activeSessionId]),
    [activeSessionId, rows, savedBaselines]
  );

  const draftStatuses = useMemo(
    () => buildDraftStatusMap(rows, baselineStatuses, draftOverrides[activeSessionId]),
    [activeSessionId, baselineStatuses, draftOverrides, rows]
  );

  const hasUnsavedChanges = useMemo(
    () => hasUnsavedAttendanceChanges(rows, baselineStatuses, draftStatuses),
    [baselineStatuses, draftStatuses, rows]
  );

  const mutation = useMutation({
    mutationFn: async (payload: {
      sessionId: string;
      records: readonly { studentId: string; status: AttendanceStatus }[];
    }) => {
      await attendanceRepository.submitSessionAttendance(payload.sessionId, payload.records);
    },
    onSuccess: (_data, payload) => {
      isSubmittingRef.current = false;
      const committedMap: Record<string, AttendanceStatus> = {};
      for (const rec of payload.records) {
        committedMap[rec.studentId] = rec.status;
      }
      setSavedBaselines((prev) => ({ ...prev, [payload.sessionId]: committedMap }));
      setDraftOverrides((prev) => {
        const next = { ...prev };
        delete next[payload.sessionId];
        return next;
      });
      const msg = `Attendance saved for ${payload.records.length} student(s).`;
      setSubmitSuccess(msg);
      setSubmitError(null);
      showToast({ tone: 'success', message: msg });
    },
    onError: (err) => {
      isSubmittingRef.current = false;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not submit attendance.';
      setSubmitError(msg);
      setSubmitSuccess(null);
      showToast({ tone: 'danger', message: msg });
    },
  });

  const counts = useMemo(() => tallyAttendanceCounts(rows, draftStatuses), [draftStatuses, rows]);

  const setStudentStatus = (studentId: string, nextStatus: AttendanceStatus) => {
    setSubmitError(null);
    setSubmitSuccess(null);
    setDraftOverrides((prev) => ({
      ...prev,
      [activeSessionId]: { ...(prev[activeSessionId] ?? {}), [studentId]: nextStatus },
    }));
  };

  const markAllPresent = () => {
    setSubmitError(null);
    setSubmitSuccess(null);
    const next: Record<string, AttendanceStatus> = {};
    for (const row of rows) {
      next[row.studentId] = 'present';
    }
    setDraftOverrides((prev) => ({ ...prev, [activeSessionId]: next }));
  };

  const discardUnsavedChanges = useCallback(() => {
    setSubmitError(null);
    setSubmitSuccess(null);
    setDraftOverrides((prev) => {
      const next = { ...prev };
      delete next[activeSessionId];
      return next;
    });
  }, [activeSessionId]);

  const selectSession = (sessionId: string) => {
    if (sessionId === activeSessionId || mutation.isPending) {
      return;
    }
    if (hasUnsavedChanges) {
      Alert.alert(
        'Unsaved attendance changes',
        'Discard your unsaved attendance marks and switch sessions?',
        [
          { text: 'Keep editing', style: 'cancel' },
          {
            text: 'Discard',
            style: 'destructive',
            onPress: () => {
              discardUnsavedChanges();
              setSelectedSessionId(sessionId);
            },
          },
        ]
      );
      return;
    }
    setSubmitError(null);
    setSubmitSuccess(null);
    setSelectedSessionId(sessionId);
  };

  const submitAttendance = () => {
    if (isSubmittingRef.current || mutation.isPending || !activeSessionId || rows.length === 0) {
      return;
    }
    isSubmittingRef.current = true;
    setSubmitError(null);
    setSubmitSuccess(null);
    const records = rows.map((row) => ({
      studentId: row.studentId,
      status: draftStatuses[row.studentId] ?? row.status,
    }));
    mutation.mutate({ sessionId: activeSessionId, records });
  };

  const errorMessage =
    query.error instanceof Error && query.error.message
      ? query.error.message
      : 'Unable to reach attendance roster service.';

  return {
    sessions: query.data?.sessions ?? [],
    activeSessionId,
    selectSession,
    editableUntilIso: query.data?.editableUntilIso ?? '',
    isSubmitted: query.data?.isSubmitted ?? false,
    isEditable: query.data?.isEditable ?? false,
    isSubstitute: query.data?.substitute ?? false,
    isSubstituted: query.data?.substituted ?? false,
    substituteFacultyName: query.data?.substituteFacultyName,
    rows,
    draftStatuses,
    counts,
    hasUnsavedChanges,
    discardUnsavedChanges,
    isSampleActive,
    isLoading: query.isLoading,
    isRefetching: query.isRefetching && !query.isLoading,
    isError: query.isError,
    errorMessage,
    isEmpty: Boolean(query.data && query.data.rows.length === 0),
    isSubmitting: mutation.isPending,
    submitError,
    submitSuccess,
    setStudentStatus,
    markAllPresent,
    submitAttendance,
    refetch: query.refetch,
  };
}
