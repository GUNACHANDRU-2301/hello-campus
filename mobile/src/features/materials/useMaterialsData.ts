import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';

import { type PickedFileInfo, type SelectOption, useToast } from '../../components';
import { BackendNotConnectedError } from '../../repositories/authRepository';
import { defaultMaterialRepository } from '../../repositories/campusRepositories';
import type {
  FacultyRepository,
  MaterialItemModel,
  MaterialRepository,
} from '../../repositories/types';
import { encodeFacultyTeachingTarget } from '../../repositories/teachingTarget';
import { useUiStore } from '../../store/uiStore';
import { type LoadedMaterialsCache, useMaterialUpload } from './useMaterialUpload';

export type MaterialsMode = 'browse' | 'upload';

export interface SubjectFilterOption {
  readonly code: string;
  readonly label: string;
}

export interface UseMaterialsDataOptions {
  readonly repository?: MaterialRepository;
  readonly facultyRepository?: FacultyRepository;
  readonly onPickFile?: () => Promise<PickedFileInfo | null>;
  readonly initialMode?: MaterialsMode;
}

function sortRecentFirst(items: readonly MaterialItemModel[]): readonly MaterialItemModel[] {
  return [...items].sort((a, b) => {
    const tA = Date.parse(a.uploadedAtIso) || 0;
    const tB = Date.parse(b.uploadedAtIso) || 0;
    return tB - tA;
  });
}

/** Coordinates Materials browsing (subject chips, search, recent-first, open) and Faculty upload. */
export function useMaterialsData({
  repository = defaultMaterialRepository,
  facultyRepository,
  onPickFile,
  initialMode,
}: UseMaterialsDataOptions = {}) {
  const devSampleEnabled = useUiStore((s) => s.devSampleDataEnabled);
  const isSampleActive = __DEV__ && devSampleEnabled;
  const { showToast } = useToast();

  const [mode, setMode] = useState<MaterialsMode>(initialMode ?? 'browse');
  const [prevInitialMode, setPrevInitialMode] = useState(initialMode);
  if (initialMode !== prevInitialMode) {
    setPrevInitialMode(initialMode);
    if (initialMode) setMode(initialMode);
  }
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [openError, setOpenError] = useState<string | null>(null);
  const [openSuccess, setOpenSuccess] = useState<string | null>(null);
  const isOpeningRef = useRef(false);

  const queryKey = useMemo(
    () => ['materials', isSampleActive ? 'dev-sample' : 'live'] as const,
    [isSampleActive]
  );

  const listQuery = useQuery<LoadedMaterialsCache>({
    queryKey,
    queryFn: async () => {
      if (__DEV__ && isSampleActive) {
        const fixtures = require('./devFixtures') as typeof import('./devFixtures');
        const sample = fixtures.getDevMaterialsSample();
        if (sample) return sample;
      }

      const materials = await repository.listMaterials();
      let courseOptions: readonly SelectOption<string>[] = repository.listCourseOptions
        ? await repository.listCourseOptions()
        : [];
      if (courseOptions.length === 0 && facultyRepository) {
        const schedule = await facultyRepository.getTodaySchedule();
        const unique = new Map<string, SelectOption<string>>();
        for (const slot of schedule.classes) {
          if (!slot.classId || !slot.classCode) continue;
          const subjectTitle = (slot.subject ?? slot.courseTitle).trim();
          const value = encodeFacultyTeachingTarget({ classId: slot.classId, subjectTitle });
          if (subjectTitle) unique.set(value, { label: `${subjectTitle} · ${slot.classCode}`, value });
        }
        courseOptions = Array.from(unique.values());
      }

      return { materials, courseOptions };
    },
  });

  const sortedMaterials = useMemo(
    () => sortRecentFirst(listQuery.data?.materials ?? []),
    [listQuery.data?.materials]
  );

  const subjectFilters = useMemo<readonly SubjectFilterOption[]>(() => {
    const map = new Map<string, SubjectFilterOption>();
    for (const item of sortedMaterials) {
      if (!map.has(item.courseCode)) {
        map.set(item.courseCode, { code: item.courseCode, label: item.courseCode });
      }
    }
    return [{ code: 'ALL', label: 'All' }, ...Array.from(map.values())];
  }, [sortedMaterials]);

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedMaterials.filter((item) => {
      if (selectedSubject !== 'ALL' && item.courseCode !== selectedSubject) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.courseCode.toLowerCase().includes(q) ||
        item.courseTitle.toLowerCase().includes(q) ||
        item.fileType.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, selectedSubject, sortedMaterials]);

  const openMutation = useMutation({
    mutationFn: async (material: MaterialItemModel) => {
      if (!repository.openMaterial) {
        throw new BackendNotConnectedError();
      }
      return repository.openMaterial(material);
    },
    onSuccess: (res, material) => {
      isOpeningRef.current = false;
      setOpenError(null);
      const msg = res?.message ?? `Opened "${material.title}".`;
      setOpenSuccess(msg);
      showToast({ tone: 'success', message: msg });
    },
    onError: (err) => {
      isOpeningRef.current = false;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not open material.';
      setOpenError(msg);
      setOpenSuccess(null);
      showToast({ tone: 'danger', message: msg });
    },
  });

  const openMaterial = (material: MaterialItemModel) => {
    if (isOpeningRef.current || openMutation.isPending) return;
    isOpeningRef.current = true;
    setOpenError(null);
    setOpenSuccess(null);
    openMutation.mutate(material);
  };

  const uploadState = useMaterialUpload({
    repository,
    queryKey,
    fallbackCourseOptions: [],
    onPickFile,
  });

  const clearFilters = () => {
    setSelectedSubject('ALL');
    setSearchQuery('');
  };

  const errorMessage =
    listQuery.error instanceof Error && listQuery.error.message
      ? listQuery.error.message
      : 'Unable to reach materials service.';

  return {
    mode,
    setMode,
    materials: sortedMaterials,
    filteredMaterials,
    subjectFilters,
    selectedSubject,
    setSelectedSubject,
    searchQuery,
    setSearchQuery,
    clearFilters,
    openMaterial,
    isOpening: openMutation.isPending,
    openError,
    openSuccess,
    courseOptions: listQuery.data?.courseOptions ?? [],
    ...uploadState,
    isSampleActive,
    isLoading: listQuery.isLoading,
    isRefetching: listQuery.isRefetching && !listQuery.isLoading,
    isError: listQuery.isError,
    errorMessage,
    isEmpty: Boolean(listQuery.data && listQuery.data.materials.length === 0),
    refetch: listQuery.refetch,
  };
}
