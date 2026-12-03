import React from 'react';

import { AnnouncementCard, EmptyState, SearchBar, SectionHeader, VStack } from '../../components';
import type { AnnouncementItemModel } from '../../repositories/types';
import { formatShortMonthDay } from '../shared/dateFormat';
import { type FilterChipOption, FilterChipsBar } from '../shared/FilterChipsBar';
import type { AnnouncementFilterMode } from './useAnnouncementsData';

export interface AnnouncementsListViewProps {
  readonly announcements: readonly AnnouncementItemModel[];
  readonly filter: AnnouncementFilterMode;
  readonly onChangeFilter: (mode: AnnouncementFilterMode) => void;
  readonly searchQuery: string;
  readonly onChangeSearch: (query: string) => void;
  readonly onClearFilters: () => void;
  readonly onOpenAnnouncement: (id: string) => void;
}

const FILTER_OPTIONS: readonly FilterChipOption<AnnouncementFilterMode>[] = [
  { label: 'All', value: 'all', testID: 'announcement-filter-all' },
  { label: 'Unread', value: 'unread', testID: 'announcement-filter-unread' },
  { label: 'Pinned', value: 'pinned', testID: 'announcement-filter-pinned' },
  { label: 'Urgent', value: 'urgent', testID: 'announcement-filter-urgent' },
  { label: 'Academic', value: 'academic', testID: 'announcement-filter-academic' },
  { label: 'Exam', value: 'exam', testID: 'announcement-filter-exam' },
  { label: 'Campus', value: 'campus', testID: 'announcement-filter-campus' },
];

/** Searchable, filterable, pinned-first Announcements list view. */
export function AnnouncementsListView({
  announcements,
  filter,
  onChangeFilter,
  searchQuery,
  onChangeSearch,
  onClearFilters,
  onOpenAnnouncement,
}: AnnouncementsListViewProps) {
  return (
    <VStack gap={16} testID="announcements-list-view">
      <SearchBar
        testID="announcements-search-bar"
        value={searchQuery}
        onChangeText={onChangeSearch}
        placeholder="Search announcements or keywords..."
        accessibilityLabel="Search campus announcements"
      />

      <FilterChipsBar<AnnouncementFilterMode>
        containerTestID="announcements-filter-chips"
        options={FILTER_OPTIONS}
        value={filter}
        onChange={onChangeFilter}
      />

      <SectionHeader
        title="Campus Notices"
        subtitle={`Pinned first · ${announcements.length} notice(s)`}
      />

      {announcements.length > 0 ? (
        <VStack gap={8} testID="announcements-list">
          {announcements.map((item) => (
            <AnnouncementCard
              key={item.id}
              testID={`announcement-card-${item.id}`}
              item={item}
              timeLabel={formatShortMonthDay(item.publishedAtIso, 'Recent')}
              onPress={() => onOpenAnnouncement(item.id)}
            />
          ))}
        </VStack>
      ) : (
        <EmptyState
          testID="announcements-filtered-empty"
          icon="search"
          title="No matching announcements"
          message="Try another search query or reset your filter."
          actionLabel="Clear filters"
          onAction={onClearFilters}
        />
      )}
    </VStack>
  );
}
