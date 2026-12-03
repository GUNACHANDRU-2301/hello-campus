import React from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AttendanceRing,
  Banner,
  Card,
  EmptyState,
  HStack,
  SectionHeader,
  Tag,
  Text,
  VStack,
} from '../../components';
import { CAMPUS_RULES } from '../../config/campusRules';
import type { StudentAttendanceOverview, SubjectAttendanceSummary } from '../../repositories/types';
import { useTheme } from '../../theme';

export interface StudentAttendanceContentProps {
  readonly overview: StudentAttendanceOverview;
}

function SubjectAttendanceRow({
  subject,
  threshold,
}: {
  readonly subject: SubjectAttendanceSummary;
  readonly threshold: number;
}) {
  const { theme } = useTheme();
  const { colors, radii } = theme;
  const clampedPct = Math.max(0, Math.min(100, Math.round(subject.percentage)));
  const isLow = subject.percentage < threshold;
  const fillColor = isLow ? colors.semantic.danger.fg : colors.semantic.success.fg;

  return (
    <Card
      testID={`subject-attendance-card-${subject.courseCode}`}
      variant="outlined"
      padding={16}
      accessibilityLabel={`${subject.courseCode} ${subject.courseTitle}, ${clampedPct} percent, ${subject.attendedClasses} of ${subject.totalClasses} classes${isLow ? `, below ${threshold}% threshold` : ''}`}
    >
      <VStack gap={8}>
        <HStack justify="space-between" gap={8}>
          <VStack gap={4} style={styles.flex}>
            <Text variant="label" tone="accent">
              {subject.courseCode}
            </Text>
            <Text variant="title" numberOfLines={2}>
              {subject.courseTitle}
            </Text>
          </VStack>
          <Tag
            label={`${clampedPct}% · ${isLow ? 'Low' : 'OK'}`}
            tone={isLow ? 'danger' : 'success'}
            icon={isLow ? 'alert-triangle' : 'check-circle-2'}
            size="sm"
          />
        </HStack>

        <View
          style={[
            styles.progressTrack,
            { backgroundColor: colors.surfaceMuted, borderRadius: radii.pill },
          ]}
        >
          <View
            style={[
              styles.progressFill,
              {
                width: `${clampedPct}%`,
                backgroundColor: fillColor,
                borderRadius: radii.pill,
              },
            ]}
          />
        </View>

        <HStack justify="space-between">
          <Text variant="caption" tone="secondary">
            {subject.attendedClasses} / {subject.totalClasses} classes attended
          </Text>
          <Text variant="caption" tone={isLow ? 'danger' : 'secondary'}>
            {isLow ? `Below ${threshold}% minimum` : `Meets ${threshold}% target`}
          </Text>
        </HStack>
      </VStack>
    </Card>
  );
}

/** Student attendance summary ring, threshold warning, and per-subject breakdown. */
export function StudentAttendanceContent({ overview }: StudentAttendanceContentProps) {
  const threshold = overview.thresholdPercent ?? CAMPUS_RULES.lowAttendanceThresholdPercent;
  const isOverallLow = overview.overallPercentage < threshold;
  const lowSubjects = overview.subjects.filter((s) => s.percentage < threshold);

  return (
    <VStack gap={20} testID="student-attendance-content">
      <Card
        testID="student-attendance-summary-card"
        variant="elevated"
        padding={20}
        accessibilityLabel={`Overall attendance ${Math.round(overview.overallPercentage)} percent, ${overview.totalAttended} of ${overview.totalConducted} classes`}
      >
        <HStack gap={16}>
          <AttendanceRing
            testID="student-attendance-ring"
            percentage={overview.overallPercentage}
            attended={overview.totalAttended}
            total={overview.totalConducted}
            thresholdPercent={threshold}
          />
          <VStack gap={8} style={styles.flex}>
            <Text variant="h3">Overall Standing</Text>
            <Text variant="bodySmall" tone="secondary">
              {overview.totalAttended} of {overview.totalConducted} classes attended across all
              courses.
            </Text>
            <Tag
              label={`Minimum required: ${threshold}%`}
              tone={isOverallLow ? 'danger' : 'success'}
              icon={isOverallLow ? 'alert-triangle' : 'check-circle-2'}
              size="sm"
            />
          </VStack>
        </HStack>
      </Card>

      {isOverallLow || lowSubjects.length > 0 ? (
        <Banner
          testID="attendance-low-warning-banner"
          tone="danger"
          title={
            isOverallLow
              ? `Overall attendance is below ${threshold}%`
              : `${lowSubjects.length} subject(s) below ${threshold}%`
          }
          message={`Maintain at least ${threshold}% attendance to avoid shortage warnings.`}
        />
      ) : null}

      <VStack gap={12}>
        <SectionHeader
          title="Subject Breakdown"
          subtitle={`${overview.subjects.length} enrolled course(s)`}
        />
        {overview.subjects.length > 0 ? (
          <VStack gap={12}>
            {overview.subjects.map((subject) => (
              <SubjectAttendanceRow
                key={subject.courseCode}
                subject={subject}
                threshold={threshold}
              />
            ))}
          </VStack>
        ) : (
          <EmptyState
            testID="student-attendance-subjects-empty"
            icon="book-open"
            title="No subject records yet"
            message="Subject-wise attendance percentages will appear once classes begin."
          />
        )}
      </VStack>
    </VStack>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  progressTrack: {
    height: 8,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
});
