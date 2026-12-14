import React from 'react';
import { ScrollView } from 'react-native';

import { AnimatedEntrance, DayOrderPill, SectionHeader, VStack } from '../../../components';
import { CAMPUS_RULES, getDayOrderLabels } from '../../../config/campusRules';
import type { EventItemModel, TimetableSlotItem } from '../../../repositories/types';
import type { FacultyHomePayload } from './devFixtures';
import { FacultyHomeDashboardSections } from './FacultyHomeDashboardSections';

export interface FacultyHomeContentProps {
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

/** Presentational sections for Faculty Home driven by repository data and CAMPUS_RULES. */
export function FacultyHomeContent({
  data,
  visibleClasses,
  currentPeriodNumber,
  now,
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
}: FacultyHomeContentProps) {
  const dayOrderCycleLength = data.dayOrderCycleLength ?? CAMPUS_RULES.dayOrderCycleLength;
  const dayLabels = getDayOrderLabels(dayOrderCycleLength);

  return (
    <VStack gap={20} testID="faculty-home-content">
      <VStack gap={8}>
        <SectionHeader
          title="Teaching Day"
          subtitle={`${dayOrderCycleLength}-day cycle · ${data.periodsPerDay ?? CAMPUS_RULES.periodsPerDay} periods`}
          actionLabel="All classes"
          onActionPress={onOpenClasses}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {dayLabels.map((_, idx) => {
            const dayIndex = idx + 1;
            const isToday = dayIndex === data.dayOrder;
            return (
              <DayOrderPill
                key={dayIndex}
                dayOrder={dayIndex}
                cycleLength={dayOrderCycleLength}
                isToday={isToday}
                selected={isToday}
                onPress={onOpenClasses}
                testID={`faculty-day-pill-${dayIndex}`}
              />
            );
          })}
        </ScrollView>
      </VStack>
      <AnimatedEntrance index={1}>
        <FacultyHomeDashboardSections
          data={data}
          visibleClasses={visibleClasses}
          currentPeriodNumber={currentPeriodNumber}
          now={now}
          totalPendingSubmissions={totalPendingSubmissions}
          onMarkAttendance={onMarkAttendance}
          onNewAssignment={onNewAssignment}
          onUploadMaterial={onUploadMaterial}
          onPostNotice={onPostNotice}
          onOpenClasses={onOpenClasses}
          onOpenAssignments={onOpenAssignments}
          onOpenAnnouncements={onOpenAnnouncements}
          onOpenEvents={onOpenEvents}
          onOpenEventDetails={onOpenEventDetails}
          onRetryEvents={onRetryEvents}
        />
      </AnimatedEntrance>
    </VStack>
  );
}
