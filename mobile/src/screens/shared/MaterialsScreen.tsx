import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  EmptyState,
  ErrorState,
  HStack,
  Logo,
  OfflineBanner,
  type PickedFileInfo,
  RefreshControl,
  SegmentedControl,
  Tag,
  Text,
  VStack,
  WakingUpBanner,
} from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';
import { FacultyMaterialUploadForm } from '../../features/materials/FacultyMaterialUploadForm';
import { MaterialsBrowseView } from '../../features/materials/MaterialsBrowseView';
import { MaterialsSkeleton } from '../../features/materials/MaterialsSkeleton';
import { type MaterialsMode, useMaterialsData } from '../../features/materials/useMaterialsData';
import type { FacultyRepository, MaterialRepository, UserRole } from '../../repositories/types';
import { useSessionStore } from '../../store/sessionStore';
import { useTheme } from '../../theme';

export interface MaterialsScreenProps {
  readonly repository?: MaterialRepository;
  readonly facultyRepository?: FacultyRepository;
  readonly onPickFile?: () => Promise<PickedFileInfo | null>;
  readonly roleOverride?: UserRole;
  readonly isOffline?: boolean;
  readonly route?: { readonly params?: { readonly initialMode?: MaterialsMode } };
}

const FACULTY_MODE_OPTIONS = [
  { label: 'Browse', value: 'browse' as const },
  { label: 'Upload', value: 'upload' as const },
];

/**
 * Screen 8 (Materials): Browse recent-first resources by subject, search,
 * open/download via MaterialRepository, Faculty upload shell via expo-document-picker,
 * and release-excluded __DEV__ sample fixtures.
 */
export function MaterialsScreen({
  repository,
  facultyRepository,
  onPickFile,
  roleOverride,
  isOffline = false,
  route,
}: MaterialsScreenProps) {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const insets = useSafeAreaInsets();
  const sessionRole = useSessionStore((s) => s.session?.user.role);
  const effectiveRole = roleOverride ?? sessionRole ?? 'student';
  const isFaculty = effectiveRole === 'faculty';
  const nav = navigation as { navigate: (route: string) => void };

  const state = useMaterialsData({
    repository,
    facultyRepository,
    onPickFile,
    initialMode: route?.params?.initialMode,
  });

  return (
    <SafeAreaView
      testID="materials-screen"
      edges={['left', 'right', 'bottom']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        testID="materials-scroll"
        refreshControl={
          <RefreshControl refreshing={state.isRefetching} onRefresh={() => void state.refetch()} />
        }
        contentContainerStyle={{
          padding: spacing[16],
          paddingBottom: insets.bottom + spacing[24],
          gap: spacing[16],
        }}
      >
        <HStack justify="space-between">
          <HStack gap={8}>
            <Logo variant="mark" size={28} enforceClearSpace={false} />
            {__DEV__ && state.isSampleActive ? (
              <Tag
                label="Sample data"
                tone="warning"
                icon="sparkles"
                size="sm"
                testID="sample-data-badge"
              />
            ) : null}
          </HStack>
          {!state.isLoading && !state.isError ? (
            <Text variant="caption" tone="accent">
              MATERIALS · {state.materials.length} FILES
            </Text>
          ) : null}
        </HStack>

        <VStack gap={4}>
          <Text variant="h1">Materials</Text>
          <Text variant="bodySmall" tone="secondary">
            Course notes, slides, sheets, and reference links
          </Text>
        </VStack>

        {__DEV__ ? (
          <DevRoleSwitcher onOpenDesignSystem={() => nav.navigate('DesignSystem')} />
        ) : null}

        <WakingUpBanner />

        <OfflineBanner
          visible={isOffline}
          onRetry={() => void state.refetch()}
          testID="materials-offline"
        />

        {isFaculty ? (
          <SegmentedControl<MaterialsMode>
            testID="materials-faculty-mode-toggle"
            options={FACULTY_MODE_OPTIONS}
            value={state.mode}
            onChange={state.setMode}
          />
        ) : null}

        {isFaculty && state.mode === 'upload' ? (
          <FacultyMaterialUploadForm
            courseOptions={state.courseOptions}
            title={state.uploadTitle}
            courseCode={state.uploadCourseCode}
            file={state.uploadFile}
            errors={state.formErrors}
            isSubmitting={state.isUploading}
            uploadError={state.uploadError}
            uploadSuccess={state.uploadSuccess}
            onChangeTitle={state.setUploadTitle}
            onChangeCourseCode={state.setUploadCourseCode}
            onPickFile={() => void state.pickUploadFile()}
            onClearFile={state.clearUploadFile}
            onSubmit={state.submitUpload}
          />
        ) : state.isLoading ? (
          <MaterialsSkeleton />
        ) : state.isError ? (
          <ErrorState
            testID="materials-error"
            title="Could not load materials"
            message={state.errorMessage}
            onRetry={() => void state.refetch()}
          />
        ) : state.isEmpty ? (
          <EmptyState
            testID="materials-empty"
            icon="folder-open"
            title="No materials uploaded"
            message="Course notes, slides, and resource links will appear here once shared."
          />
        ) : (
          <MaterialsBrowseView
            materials={state.filteredMaterials}
            subjectFilters={state.subjectFilters}
            selectedSubject={state.selectedSubject}
            onSelectSubject={state.setSelectedSubject}
            searchQuery={state.searchQuery}
            onChangeSearch={state.setSearchQuery}
            onClearFilters={state.clearFilters}
            onOpenMaterial={state.openMaterial}
            openError={state.openError}
            openSuccess={state.openSuccess}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
});
