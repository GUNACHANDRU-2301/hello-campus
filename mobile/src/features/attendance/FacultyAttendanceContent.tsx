import React from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import {
  AttendanceStatusToggle,
  Banner,
  Button,
  Card,
  HStack,
  SectionHeader,
  Tag,
  Text,
  VStack,
} from '../../components';
import { CAMPUS_RULES } from '../../config/campusRules';
import type { AttendanceStatus, FacultyAttendanceRosterRow } from '../../repositories/types';
import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import type { FacultyAttendanceSessionOption } from './devFixtures';

export interface FacultyAttendanceContentProps {
  readonly sessions: readonly FacultyAttendanceSessionOption[];
  readonly activeSessionId: string;
  readonly onSelectSession: (sessionId: string) => void;
  readonly editableUntilIso: string;
  readonly isSubmitted: boolean;
  readonly isEditable: boolean;
  readonly isSubstitute?: boolean;
  readonly isSubstituted?: boolean;
  readonly substituteFacultyName?: string;
  readonly rows: readonly FacultyAttendanceRosterRow[];
  readonly draftStatuses: Record<string, AttendanceStatus>;
  readonly counts: Record<AttendanceStatus, number>;
  readonly hasUnsavedChanges: boolean;
  readonly isSubmitting: boolean;
  readonly submitError: string | null;
  readonly submitSuccess: string | null;
  readonly onChangeStatus: (studentId: string, next: AttendanceStatus) => void;
  readonly onMarkAllPresent: () => void;
  readonly onSubmit: () => void;
}

function formatEditDeadline(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return `${CAMPUS_RULES.attendanceEditWindowHours}h post-session window`;
  }
  return `Editable until ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
}

/** Faculty roll-call roster with session picker, bulk All Present, and submit feedback. */
export function FacultyAttendanceContent({
  sessions,
  activeSessionId,
  onSelectSession,
  editableUntilIso,
  isSubmitted,
  isEditable,
  isSubstitute = false,
  isSubstituted = false,
  substituteFacultyName,
  rows,
  draftStatuses,
  counts,
  hasUnsavedChanges,
  isSubmitting,
  submitError,
  submitSuccess,
  onChangeStatus,
  onMarkAllPresent,
  onSubmit,
}: FacultyAttendanceContentProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  return (
    <VStack gap={16} testID="faculty-attendance-content">
      {sessions.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <HStack gap={8}>
            {sessions.map((session) => {
              const selected = session.sessionId === activeSessionId;
              return (
                <Pressable
                  key={session.sessionId}
                  testID={`attendance-session-pill-${session.sessionId}`}
                  onPress={() => onSelectSession(session.sessionId)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${session.courseCode} ${session.courseTitle}, ${session.periodLabel}`}
                  style={[
                    styles.sessionPill,
                    {
                      minHeight: MIN_TOUCH_TARGET_DP,
                      borderRadius: radii.lg,
                      paddingHorizontal: spacing[16],
                      paddingVertical: spacing[8],
                      backgroundColor: selected ? colors.accent : colors.surface,
                      borderColor: selected ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Text variant="label" color={selected ? colors.onAccent : colors.textPrimary}>
                    {session.courseCode}
                  </Text>
                  <Text variant="caption" color={selected ? colors.onAccent : colors.textSecondary}>
                    {session.periodLabel}
                  </Text>
                  <HStack gap={4}>
                    {session.substitute ? <Tag label="Substitute" tone="info" size="sm" /> : null}
                    {session.substituted ? <Tag label="Substituted" tone="warning" size="sm" /> : null}
                    <Tag
                      label={session.substituted ? 'Substituted' : session.isSubmitted ? (session.isEditable ? 'Marked' : 'Locked') : 'Pending'}
                      tone={session.isSubmitted ? (session.isEditable ? 'success' : 'neutral') : 'warning'}
                      size="sm"
                    />
                  </HStack>
                </Pressable>
              );
            })}
          </HStack>
        </ScrollView>
      ) : null}

      <Card variant="elevated" padding={16}>
        <VStack gap={12}>
          <HStack justify="space-between" gap={8}>
            <VStack gap={4} style={styles.flex}>
              <Text variant="title">Roll-Call Summary</Text>
              <Text variant="caption" tone="secondary">
                {CAMPUS_RULES.attendanceEditWindowHours}h edit window ·{' '}
                {formatEditDeadline(editableUntilIso)}
              </Text>
            </VStack>
            {isEditable ? <Button
              testID="mark-all-present-btn"
              variant="secondary"
              size="sm"
              label="All present"
              leftIcon="check-circle-2"
              disabled={isSubmitting || rows.length === 0}
              onPress={onMarkAllPresent}
            /> : <Tag label={isSubmitted ? 'Locked' : 'Pending'} tone="neutral" size="sm" />}
          </HStack>

          <HStack gap={8} style={styles.wrapRow}>
            <Tag label={`P: ${counts.present}`} tone="success" size="sm" />
            <Tag label={`A: ${counts.absent}`} tone="danger" size="sm" />
            <Tag label={`L: ${counts.late}`} tone="warning" size="sm" />
            <Tag label={`OD: ${counts.onDuty}`} tone="info" size="sm" />
            {hasUnsavedChanges ? <Tag testID="attendance-unsaved-badge" label="Unsaved changes" tone="warning" icon="alert-triangle" size="sm" /> : null}
            {isSubstitute ? <Tag label="Substitute" tone="info" size="sm" /> : null}
            {isSubstituted ? <Tag label="Substituted" tone="warning" size="sm" /> : null}
          </HStack>
          {isSubstituted ? (
            <Banner
              testID="attendance-substituted-banner"
              tone="info"
              title="Session substituted"
              message={substituteFacultyName ? `Covered by ${substituteFacultyName} for this date.` : 'Assigned to a substitute faculty for this date.'}
            />
          ) : null}
        </VStack>
      </Card>

      {submitError ? (
        <Banner
          testID="attendance-submit-error"
          tone="danger"
          title="Could not save attendance"
          message={submitError}
        />
      ) : null}

      {submitSuccess ? (
        <Banner
          testID="attendance-submit-success"
          tone="success"
          title="Attendance saved"
          message={submitSuccess}
        />
      ) : null}

      <SectionHeader title="Students" subtitle={`${rows.length} enrolled`} />

      <VStack gap={12}>
        {rows.map((row) => {
          const currentStatus = draftStatuses[row.studentId] ?? row.status;
          return (
            <Card key={row.studentId} testID={`roster-row-${row.studentId}`} padding={12}>
              <VStack gap={8}>
                <HStack justify="space-between" gap={8}>
                  <Text variant="title" numberOfLines={1} style={styles.flex}>
                    {row.fullName}
                  </Text>
                  <Tag label={row.rollNumber} tone="neutral" size="sm" />
                </HStack>
                <AttendanceStatusToggle
                  testID={`attendance-toggle-${row.studentId}`}
                  compact
                  disabled={isSubmitting || !isEditable}
                  value={currentStatus}
                  onChange={(next) => onChangeStatus(row.studentId, next)}
                />
              </VStack>
            </Card>
          );
        })}
      </VStack>

      {isEditable ? <Button
        testID="submit-attendance-btn"
        variant="primary"
        label="Submit Attendance"
        loading={isSubmitting}
        disabled={isSubmitting || rows.length === 0}
        onPress={onSubmit}
      /> : null}
    </VStack>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  wrapRow: {
    flexWrap: 'wrap',
  },
  sessionPill: {
    borderWidth: 1,
    justifyContent: 'center',
  },
});
