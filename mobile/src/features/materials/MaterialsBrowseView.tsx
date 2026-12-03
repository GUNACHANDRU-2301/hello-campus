import React from 'react';

import {
  Banner,
  EmptyState,
  MaterialItem,
  SearchBar,
  SectionHeader,
  VStack,
} from '../../components';
import type { MaterialItemModel } from '../../repositories/types';
import { formatShortMonthDay } from '../shared/dateFormat';
import { FilterChipsBar } from '../shared/FilterChipsBar';
import type { SubjectFilterOption } from './useMaterialsData';

export interface MaterialsBrowseViewProps {
  readonly materials: readonly MaterialItemModel[];
  readonly subjectFilters: readonly SubjectFilterOption[];
  readonly selectedSubject: string;
  readonly onSelectSubject: (code: string) => void;
  readonly searchQuery: string;
  readonly onChangeSearch: (query: string) => void;
  readonly onClearFilters: () => void;
  readonly onOpenMaterial: (item: MaterialItemModel) => void;
  readonly openError: string | null;
  readonly openSuccess: string | null;
}

/** Student/Faculty Materials browse view: search, subject chips, recent-first cards, open/download. */
export function MaterialsBrowseView({
  materials,
  subjectFilters,
  selectedSubject,
  onSelectSubject,
  searchQuery,
  onChangeSearch,
  onClearFilters,
  onOpenMaterial,
  openError,
  openSuccess,
}: MaterialsBrowseViewProps) {
  const chipOptions = subjectFilters.map((opt) => ({
    label: opt.label,
    value: opt.code,
    testID: `material-subject-chip-${opt.code}`,
  }));

  return (
    <VStack gap={16} testID="materials-browse-view">
      <SearchBar
        testID="materials-search-bar"
        value={searchQuery}
        onChangeText={onChangeSearch}
        placeholder="Search notes, slides, or subjects..."
        accessibilityLabel="Search course materials"
      />

      <FilterChipsBar
        containerTestID="materials-subject-filters"
        options={chipOptions}
        value={selectedSubject}
        onChange={onSelectSubject}
      />

      {openError ? (
        <Banner
          testID="material-open-error"
          tone="danger"
          title="Could not open material"
          message={openError}
        />
      ) : null}

      {openSuccess ? (
        <Banner
          testID="material-open-success"
          tone="success"
          title="Material ready"
          message={openSuccess}
        />
      ) : null}

      <SectionHeader
        title="Resources"
        subtitle={`Sorted recent first · ${materials.length} item(s)`}
      />

      {materials.length > 0 ? (
        <VStack gap={8} testID="materials-list">
          {materials.map((item) => (
            <MaterialItem
              key={item.id}
              testID={`material-card-${item.id}`}
              item={item}
              dateLabel={formatShortMonthDay(item.uploadedAtIso, 'Recent')}
              onOpen={() => onOpenMaterial(item)}
            />
          ))}
        </VStack>
      ) : (
        <EmptyState
          testID="materials-filtered-empty"
          icon="search"
          title="No matching materials"
          message="Try another search keyword or reset the subject filter."
          actionLabel="Clear filters"
          onAction={onClearFilters}
        />
      )}
    </VStack>
  );
}
