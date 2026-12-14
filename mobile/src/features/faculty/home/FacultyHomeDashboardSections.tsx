import React from 'react';

import {
  AnnouncementCard,
  Banner,
  Button,
  Card,
  HStack,
  ListItem,
  SectionHeader,
  StatTile,
  Tag,
  Text,
  TimetableSlot,
  VStack,
} from '../../../components';
import { useTheme } from '../../../theme';
import { TodayEventsHomeSection } from '../../events/TodayEventsHomeSection';
import type { FacultyHomePayload } from './devFixtures';
import { formatShortMonthDay, formatTimeRange12h } from '../../shared/dateFormat';
import type { EventItemModel, TimetableSlotItem } from '../../../repositories/types';

export interface FacultyHomeDashboardSectionsProps {
  readonly data: FacultyHomePayload;
  readonly visibleClasses: readonly TimetableSlotItem[];
  readonly currentPeriodNumber: number | null;
  readonly now?: Date;
  readonly totalPendingSubmissions: number;
  readonly onMarkAttendance: (sessionId?: string) => void;
  readonly onNewAssignment: () => void;
  readonly onUploadMaterial: () => void;
  readonly onPostNotice: () => void;
  readonly onOpenClasses: () => void;
  readonly onOpenAssignments: () => void;
  readonly onOpenAnnouncements: () => void;
  readonly onOpenEvents?: () => void;
  readonly onOpenEventDetails?: (event: EventItemModel) => void;
  readonly onRetryEvents?: () => void;
}

function isCurrentPeriod(slot: TimetableSlotItem, periodNumber: number | null): boolean {
  return (
    periodNumber !== null &&
    periodNumber >= slot.periodNumber &&
    periodNumber <= slot.periodNumber + Math.max(1, slot.periodSpan ?? 1) - 1
  );
}

export function FacultyHomeDashboardSections({
  data,
  visibleClasses,
  currentPeriodNumber,
  now = new Date(),
  totalPendingSubmissions,
  onMarkAttendance,
  onNewAssignment,
  onUploadMaterial,
  onPostNotice,
  onOpenClasses,
  onOpenAssignments,
  onOpenAnnouncements,
  onOpenEvents,
  onOpenEventDetails,
  onRetryEvents,
}: FacultyHomeDashboardSectionsProps) {
  const { theme } = useTheme();
  const pendingClasses = visibleClasses.filter((slot) => {
    const sess = data.todaySessions.find((session) => session.slotId === slot.id);
    return !sess?.isSubmitted && !sess?.substituted;
  });
  const currentPending = pendingClasses.find((slot) => isCurrentPeriod(slot, currentPeriodNumber));
  const nextPending =
    pendingClasses.find((slot) => slot.periodNumber >= (currentPeriodNumber ?? 1)) ??
    pendingClasses[0];
  const selectedSlot = currentPending ?? nextPending ?? visibleClasses[0] ?? null;
  const selectedSession = selectedSlot
    ? data.todaySessions.find((session) => session.slotId === selectedSlot.id)
    : undefined;
  const selectedMarked = Boolean(selectedSession?.isSubmitted);

  return (
    <VStack gap={20}>
      <Card variant="darkAccent" padding={20} testID="faculty-quick-attendance-card">
        <VStack gap={12}>
          <HStack justify="space-between" wrap="wrap" gap={8}>
            <Tag label="QUICK ROLL CALL" tone="lime" icon="users" size="sm" />
            {selectedSession?.substitute ? <Tag label="Substitute" tone="info" size="sm" /> : null}
            {selectedSession?.substituted ? <Tag label="Substituted" tone="warning" size="sm" /> : null}
            <Tag
              label={
                selectedSession?.substituted
                  ? 'Substituted'
                  : selectedMarked && !selectedSession?.isEditable
                    ? 'Locked'
                    : selectedMarked
                      ? 'Marked'
                      : 'Pending'
              }
              tone={selectedMarked ? 'success' : 'warning'}
              size="sm"
            />
          </HStack>
          <Text variant="display" color={theme.colors.accent}>
            {selectedSlot
              ? formatTimeRange12h(selectedSlot.startTime, selectedSlot.endTime, '–')
              : 'Roll Call'}
          </Text>
          <VStack gap={4}>
            <Text variant="h2" color={theme.colors.brand.offWhite}>
              {selectedSlot ? selectedSlot.courseTitle : 'No teaching sessions today'}
            </Text>
            <Text variant="bodySmall" color={theme.colors.brand.offWhite}>
              {selectedSlot
                ? `Period ${selectedSlot.periodNumber} · ${selectedSlot.classCode ?? selectedSlot.batchOrSection ?? ''}`
                : 'Your published sessions will appear here.'}
            </Text>
          </VStack>
          <Button
            testID="faculty-mark-attendance-cta"
            label="Mark attendance"
            variant="primary"
            size="lg"
            fullWidth
            leftIcon="check-circle-2"
            onPress={() => onMarkAttendance(selectedSession?.sessionId)}
          />
        </VStack>
      </Card>

      <HStack gap={8} wrap="wrap">
        <Button label="Mark Attendance" variant="secondary" size="sm" onPress={() => onMarkAttendance()} />
        <Button label="New Assignment" variant="secondary" size="sm" onPress={onNewAssignment} />
        <Button label="Upload Material" variant="secondary" size="sm" onPress={onUploadMaterial} />
        <Button label="Post Notice" variant="secondary" size="sm" onPress={onPostNotice} />
      </HStack>

      <HStack gap={12} wrap="wrap">
        <StatTile label="PENDING ATTENDANCE" value={`${data.todaySessions.filter((session) => !session.isSubmitted).length}`} hint="Today's sessions" icon="users" />
        <StatTile label="AWAITING REVIEW" value={`${totalPendingSubmissions}`} hint={`${data.pendingReviews.length} assignment(s)`} icon="clipboard-list" />
        <StatTile label="BELOW THRESHOLD" value={`${data.lowAttendanceStudents.length}`} hint="Top 20 students" icon="alert-triangle" />
      </HStack>

      <VStack gap={8}>
        <SectionHeader title="Today's Classes" actionLabel="Schedule" onActionPress={onOpenClasses} />
        {visibleClasses.length > 0 ? (
          <VStack gap={12}>
            {visibleClasses.map((slot) => {
              const session = data.todaySessions.find((item) => item.slotId === slot.id);
              const isSub = Boolean(session?.substitute || slot.substitute);
              const isSubstituted = Boolean(session?.substituted || slot.substituted);
              const status = isSubstituted
                ? 'Substituted'
                : session?.isSubmitted
                  ? session.isEditable
                    ? 'Marked'
                    : 'Locked'
                  : 'Pending';
              return (
                <Card key={slot.id} variant={isCurrentPeriod(slot, currentPeriodNumber) ? 'elevated' : 'outlined'} padding={12}>
                  <VStack gap={8}>
                    <TimetableSlot
                      testID={`faculty-class-slot-${slot.id}`}
                      periodNumber={slot.periodNumber}
                      startTime={slot.startTime}
                      endTime={slot.endTime}
                      courseCode={slot.courseCode}
                      courseTitle={slot.courseTitle}
                      room={slot.room}
                      instructorOrBatch={slot.batchOrSection}
                      isSubstitute={isSub}
                      isSubstituted={isSubstituted}
                      isCurrent={isCurrentPeriod(slot, currentPeriodNumber)}
                      onPress={() => onMarkAttendance(session?.sessionId)}
                    />
                    <HStack gap={8} wrap="wrap">
                      <Tag
                        label={status}
                        tone={status === 'Marked' ? 'success' : status === 'Locked' ? 'neutral' : 'warning'}
                        size="sm"
                      />
                      {isSub ? <Tag label="Substitute" tone="info" size="sm" /> : null}
                    </HStack>
                  </VStack>
                </Card>
              );
            })}
          </VStack>
        ) : (
          <Banner tone="success" title="No classes scheduled" message="There are no teaching sessions today." />
        )}
      </VStack>

      <VStack gap={8}>
        <SectionHeader title="Assignments Awaiting Review" actionLabel="Review all" onActionPress={onOpenAssignments} />
        {data.pendingReviews.length ? (
          <Card variant="elevated" padding={12}>
            <VStack gap={4}>
              {data.pendingReviews.map((review) => (
                <ListItem
                  key={review.assignmentId}
                  leadingIcon="clipboard-list"
                  title={review.title}
                  subtitle={`${review.classCode} · Due ${formatShortMonthDay(review.dueAtIso)} · ${review.pendingCount}/${review.totalCount} pending`}
                  trailing={<Tag label={`${review.pendingCount} pending`} tone="warning" size="sm" />}
                  showChevron
                  onPress={onOpenAssignments}
                />
              ))}
            </VStack>
          </Card>
        ) : (
          <Banner tone="success" title="Reviews up to date" message="No assignments are awaiting review." />
        )}
      </VStack>

      {onOpenEvents ? (
        <TodayEventsHomeSection
          events={data.todayEvents ?? []}
          now={now}
          errorMessage={data.todayEventsError ?? null}
          onRetry={onRetryEvents}
          onViewAll={onOpenEvents}
          onOpenEvent={(ev) => onOpenEventDetails?.(ev)}
          testIDPrefix="faculty-today-events"
        />
      ) : null}

      <VStack gap={8}>
        <SectionHeader title="Low Attendance" />
        {data.lowAttendanceStudents.length ? (
          <Card variant="elevated" padding={12}>
            <VStack gap={4}>
              {data.lowAttendanceStudents.slice(0, 5).map((student) => (
                <ListItem
                  key={`${student.studentId}-${student.classId}-${student.subjectTitle}`}
                  leadingIcon="alert-triangle"
                  title={student.fullName}
                  subtitle={`${student.subjectTitle} · ${student.classCode} · ${student.attendedCount}/${student.totalCount} (${student.attendancePercent}%)`}
                  trailing={<Tag label={`${student.attendancePercent}%`} tone="danger" size="sm" />}
                />
              ))}
            </VStack>
          </Card>
        ) : (
          <Banner tone="success" title="Attendance on track" message="No students are below the attendance threshold." />
        )}
      </VStack>

      <VStack gap={8}>
        <SectionHeader title="Latest Announcements" actionLabel="View all" onActionPress={onOpenAnnouncements} />
        {data.announcements.length ? (
          <VStack gap={12}>
            {data.announcements.slice(0, 2).map((item) => (
              <AnnouncementCard
                key={item.id}
                item={item}
                timeLabel={formatShortMonthDay(item.publishedAtIso, 'Recent')}
                onPress={onOpenAnnouncements}
              />
            ))}
          </VStack>
        ) : (
          <Banner tone="success" title="No recent announcements" message="New notices will appear here." />
        )}
      </VStack>
    </VStack>
  );
}
