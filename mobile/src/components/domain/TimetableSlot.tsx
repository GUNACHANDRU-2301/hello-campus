import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { TimetableSlotType } from '../../repositories/types';
import { formatTimeRange12h } from '../../features/shared/dateFormat';
import { useTheme } from '../../theme';
import { Icon } from '../primitives/Icon';
import { Tag, type TagTone } from '../primitives/Tag';
import { Text } from '../primitives/Text';
import { Card } from '../surfaces/Card';

export interface TimetableSlotProps {
  readonly periodNumber: number;
  readonly periodSpan?: number;
  readonly startTime: string;
  readonly endTime: string;
  readonly courseCode?: string;
  readonly courseTitle: string;
  readonly room: string;
  readonly instructorOrBatch?: string;
  readonly facultyInitials?: readonly string[];
  readonly slotType?: TimetableSlotType;
  readonly isCurrent?: boolean;
  readonly isSubstitute?: boolean;
  readonly isSubstituted?: boolean;
  readonly onPress?: () => void;
  readonly testID?: string;
}

const SLOT_TYPE_META: Record<TimetableSlotType, { label: string; tone: TagTone }> = {
  theory: { label: 'Theory', tone: 'neutral' },
  practical: { label: 'Practical', tone: 'info' },
  project: { label: 'Project', tone: 'lime' },
  library: { label: 'Library', tone: 'success' },
  free: { label: 'Free', tone: 'neutral' },
};

/** Timetable period card supporting multi-period spans, multiple faculty initials, and free slots. */
export function TimetableSlot({
  periodNumber,
  periodSpan = 1,
  startTime,
  endTime,
  courseTitle,
  room,
  instructorOrBatch,
  facultyInitials,
  slotType,
  isCurrent = false,
  isSubstitute = false,
  isSubstituted = false,
  onPress,
  testID,
}: TimetableSlotProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  const isFree = slotType === 'free';
  const endPeriod = periodNumber + Math.max(1, periodSpan) - 1;
  const periodLabel = periodSpan > 1 ? `P${periodNumber}–P${endPeriod}` : `P${periodNumber}`;
  const facultyDisplay =
    isSubstitute && instructorOrBatch
      ? `Substitute: ${instructorOrBatch}`
      : facultyInitials && facultyInitials.length > 0
        ? facultyInitials.join(' · ')
        : instructorOrBatch;
  const typeMeta = slotType ? SLOT_TYPE_META[slotType] : null;
  const displayRange = formatTimeRange12h(startTime, endTime);

  return (
    <Card
      testID={testID}
      variant={isFree ? 'muted' : isCurrent ? 'elevated' : 'outlined'}
      padding={16}
      onPress={onPress}
      accessibilityLabel={`${periodLabel}, ${courseTitle}, ${displayRange}, ${room}`}
      style={{
        borderColor: isCurrent ? colors.accentText : colors.border,
        borderWidth: isCurrent ? 1.5 : 1,
      }}
    >
      <View style={[styles.row, { gap: spacing[12] }]}>
        <View
          style={[
            styles.strip,
            {
              width: 4,
              borderRadius: radii.pill,
              backgroundColor: isFree
                ? colors.border
                : isCurrent
                  ? colors.accent
                  : colors.borderStrong,
            },
          ]}
        />
        <View style={[styles.content, { gap: spacing[8] }]}>
          <View style={styles.topRow}>
            <View style={[styles.metaLeft, { gap: spacing[8] }]}>
              <Tag label={periodLabel} tone={isCurrent ? 'lime' : 'neutral'} size="sm" />
              <Text variant="caption" tone="secondary">
                {displayRange}
              </Text>
            </View>
            <View style={[styles.metaLeft, { gap: spacing[4] }]}>
              {isSubstitute ? <Tag label="Substitute" tone="info" size="sm" /> : null}
              {isSubstituted ? <Tag label="Substituted" tone="warning" size="sm" /> : null}
              {typeMeta ? <Tag label={typeMeta.label} tone={typeMeta.tone} size="sm" /> : null}
              {isCurrent ? <Tag label="Live" tone="success" icon="clock-3" size="sm" /> : null}
            </View>
          </View>

          <View style={{ gap: spacing[4] }}>
            <Text variant="title" tone={isFree ? 'secondary' : 'primary'} numberOfLines={2}>
              {courseTitle}
            </Text>
          </View>

          <View style={[styles.footerRow, { gap: spacing[12] }]}>
            {room ? (
              <View style={[styles.metaItem, { gap: spacing[4] }]}>
                <Icon name="home" size="xs" tone="secondary" />
                <Text variant="caption" tone="secondary">
                  {room}
                </Text>
              </View>
            ) : null}
            {facultyDisplay ? (
              <View style={[styles.metaItem, { gap: spacing[4] }]}>
                <Icon name="user" size="xs" tone="secondary" />
                <Text variant="caption" tone="secondary" numberOfLines={1}>
                  {facultyDisplay}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  strip: {
    alignSelf: 'stretch',
  },
  content: {
    flex: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
