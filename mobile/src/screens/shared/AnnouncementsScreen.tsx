import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  EmptyState,
  ErrorState,
  HStack,
  Logo,
  OfflineBanner,
  RefreshControl,
  Tag,
  Text,
  VStack,
  WakingUpBanner,
} from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';
import { AnnouncementDetailView } from '../../features/announcements/AnnouncementDetailView';
import { resolveNotificationTabRoute } from '../../features/announcements/announcementHelpers';
import { AnnouncementsListView } from '../../features/announcements/AnnouncementsListView';
import { AnnouncementsSkeleton } from '../../features/announcements/AnnouncementsSkeleton';
import { CreateAnnouncementForm } from '../../features/announcements/CreateAnnouncementForm';
import { NotificationsCenterView } from '../../features/announcements/NotificationsCenterView';
import {
  type AnnouncementsTabSection,
  useAnnouncementsData,
} from '../../features/announcements/useAnnouncementsData';
import { type FilterChipOption, FilterChipsBar } from '../../features/shared/FilterChipsBar';
import type {
  AnnouncementRepository,
  NotificationItemModel,
  NotificationTargetKind,
  UserRole,
} from '../../repositories/types';
import { useSessionStore } from '../../store/sessionStore';
import { useTheme } from '../../theme';

export interface AnnouncementsScreenProps {
  readonly repository?: AnnouncementRepository;
  readonly roleOverride?: UserRole;
  readonly isOffline?: boolean;
  readonly onOpenRelated?: (targetKind: NotificationTargetKind, targetId?: string) => void;
  readonly route?: { readonly params?: { readonly initialSection?: AnnouncementsTabSection } };
}

/**
 * Screen 9 (Announcements & Notifications): Priority/category bulletins, pinned first,
 * detail + repository mark-as-read, day-grouped notifications center with tap-to-open &
 * mark-all-read, and Faculty/Staff create announcement UI (FCM push wired separately).
 */
export function AnnouncementsScreen({
  repository,
  roleOverride,
  isOffline = false,
  onOpenRelated,
  route,
}: AnnouncementsScreenProps) {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const insets = useSafeAreaInsets();
  const sessionUser = useSessionStore((s) => s.session?.user);
  const effectiveRole = roleOverride ?? sessionUser?.role ?? 'student';
  const canCreate = effectiveRole === 'faculty' || effectiveRole === 'admin';
  const nav = navigation as { navigate: (route: string, params?: Record<string, unknown>) => void };

  const state = useAnnouncementsData(
    repository,
    effectiveRole,
    route?.params?.initialSection ?? 'announcements'
  );

  const sectionOptions: readonly FilterChipOption<AnnouncementsTabSection>[] = [
    { label: 'Announcements', value: 'announcements', testID: 'section-announcements-chip' },
    { label: 'Notifications', value: 'notifications', testID: 'section-notifications-chip' },
    ...(canCreate
      ? [{ label: 'Publish', value: 'create' as const, testID: 'section-create-chip' }]
      : []),
  ];

  const handleOpenNotification = (item: NotificationItemModel) => {
    if (item.isUnread) {
      state.markNotificationRead(item.id);
    }
    if (item.targetKind === 'announcement' && item.targetId) {
      state.setSection('announcements');
      state.openAnnouncement(item.targetId);
      return;
    }
    if (onOpenRelated) {
      onOpenRelated(item.targetKind, item.targetId);
      return;
    }
    if (item.targetKind === 'materials') {
      nav.navigate('Materials');
      return;
    }
    nav.navigate('MainTabs', {
      screen: resolveNotificationTabRoute(item.targetKind, effectiveRole),
    });
  };

  return (
    <SafeAreaView
      testID="announcements-screen"
      edges={['left', 'right', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <ScrollView
        testID="announcements-scroll"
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
              {state.unreadNotificationCount} UNREAD
            </Text>
          ) : null}
        </HStack>

        <VStack gap={4}>
          <Text variant="h1">Announcements</Text>
          <Text variant="bodySmall" tone="secondary">
            Campus bulletins, priority alerts, and notification history
          </Text>
        </VStack>

        {__DEV__ ? (
          <DevRoleSwitcher onOpenDesignSystem={() => nav.navigate('DesignSystem')} />
        ) : null}

        <OfflineBanner
          visible={isOffline}
          onRetry={() => void state.refetch()}
          testID="announcements-offline"
        />

        <WakingUpBanner />

        {state.selectedAnnouncement ? (
          <AnnouncementDetailView
            announcement={state.selectedAnnouncement}
            isMarkingRead={state.isMarkingRead}
            markReadError={state.markReadError}
            markReadSuccess={state.markReadSuccess}
            canManage={
              canCreate &&
              (effectiveRole === 'admin' ||
                !state.selectedAnnouncement.authorUserId ||
                state.selectedAnnouncement.authorUserId === sessionUser?.id)
            }
            isUpdating={state.isUpdating}
            editError={state.editError}
            isDeleting={state.isDeleting}
            deleteError={state.deleteError}
            onBack={state.closeDetail}
            onMarkAsRead={() => state.markAnnouncementRead(state.selectedAnnouncement!.id)}
            onSaveEdit={(input) => state.editAnnouncement(state.selectedAnnouncement!.id, input)}
            onConfirmDelete={() => state.deleteAnnouncement(state.selectedAnnouncement!.id)}
            onClearManageErrors={() => {
              state.clearEditError();
              state.clearDeleteError();
            }}
          />
        ) : (
          <>
            <FilterChipsBar<AnnouncementsTabSection>
              containerTestID="announcements-section-tabs"
              options={sectionOptions}
              value={state.section}
              onChange={state.setSection}
            />

            {canCreate && state.section === 'create' ? (
              <CreateAnnouncementForm
                title={state.title}
                body={state.body}
                audience={state.audience}
                targetClassId={state.targetClassId}
                classOptions={state.classOptions}
                role={effectiveRole}
                priority={state.priority}
                images={state.images}
                imageError={state.imageError}
                registrationUrl={state.registrationUrl}
                hasRegistrationDeadline={state.hasRegistrationDeadline}
                registrationDeadline={state.registrationDeadline}
                hasEventSchedule={state.hasEventSchedule}
                eventDate={state.eventDate}
                eventStartTime={state.eventStartTime}
                eventEndTime={state.eventEndTime}
                venue={state.venue}
                errors={state.formErrors}
                isSubmitting={state.isCreating}
                createError={state.createError}
                createSuccess={state.createSuccess}
                onChangeTitle={state.setTitle}
                onChangeBody={state.setBody}
                onChangeAudience={state.setAudience}
                onChangeTargetClass={state.setTargetClassId}
                onChangePriority={state.setPriority}
                onPickImages={() => void state.pickImages()}
                onRemoveImage={state.removeImage}
                onChangeAltText={state.updateImageAltText}
                onChangeRegistrationUrl={state.setRegistrationUrl}
                onToggleDeadline={state.setHasRegistrationDeadline}
                onChangeDeadline={state.setRegistrationDeadline}
                onToggleEvent={state.setHasEventSchedule}
                onChangeEventDate={state.setEventDate}
                onChangeStartTime={state.setEventStartTime}
                onChangeEndTime={state.setEventEndTime}
                onChangeVenue={state.setVenue}
                onSubmit={state.submitCreate}
              />
            ) : state.isLoading ? (
              <AnnouncementsSkeleton />
            ) : state.isError ? (
              <ErrorState
                testID="announcements-error"
                title="Could not load announcements"
                message={state.errorMessage}
                onRetry={() => void state.refetch()}
              />
            ) : state.isEmpty ? (
              <EmptyState
                testID="announcements-empty"
                icon="megaphone"
                title="No announcements yet"
                message="Campus notices and notification alerts will appear here once published."
              />
            ) : state.section === 'notifications' ? (
              <NotificationsCenterView
                groups={state.notificationGroups}
                unreadCount={state.unreadNotificationCount}
                isMarkingAllRead={state.isMarkingAllRead}
                notifError={state.notifError}
                notifSuccess={state.notifSuccess}
                onOpenNotification={handleOpenNotification}
                onMarkAllRead={state.markAllNotificationsRead}
              />
            ) : (
              <AnnouncementsListView
                announcements={state.filteredAnnouncements}
                filter={state.filter}
                onChangeFilter={state.setFilter}
                searchQuery={state.searchQuery}
                onChangeSearch={state.setSearchQuery}
                onClearFilters={state.clearFilters}
                onOpenAnnouncement={state.openAnnouncement}
              />
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
