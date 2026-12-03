import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { AssignmentItem } from '../../repositories/types';
import { useTheme } from '../../theme';
import { Tag, type TagTone } from '../primitives/Tag';
import { Text } from '../primitives/Text';
import { Card } from '../surfaces/Card';

export interface AssignmentCardProps {
  readonly item: AssignmentItem;
  readonly dueLabel: string;
  readonly onPress?: () => void;
  readonly testID?: string;
}

const STATUS_META: Record<
  AssignmentItem['status'],
  { label: string; tone: TagTone; icon: 'clock-3' | 'check-circle-2' | 'sparkles' | 'alert-circle' }
> = {
  pending: { label: 'Pending', tone: 'warning', icon: 'clock-3' },
  submitted: { label: 'Submitted', tone: 'info', icon: 'check-circle-2' },
  graded: { label: 'Graded', tone: 'success', icon: 'sparkles' },
  overdue: { label: 'Overdue', tone: 'danger', icon: 'alert-circle' },
};

/** Assignment summary card showing course tag, due countdown, and submission status. */
export function AssignmentCard({ item, dueLabel, onPress, testID }: AssignmentCardProps) {
  const { theme } = useTheme();
  const { spacing } = theme;
  const meta = STATUS_META[item.status];

  return (
    <Card
      testID={testID}
      variant="elevated"
      padding={16}
      onPress={onPress}
      accessibilityLabel={`${item.title}, ${item.courseCode}, ${meta.label}, ${dueLabel}`}
    >
      <View style={{ gap: spacing[8] }}>
        <View style={styles.topRow}>
          <Tag label={item.courseCode} tone="neutral" size="sm" />
          <Tag label={meta.label} tone={meta.tone} icon={meta.icon} size="sm" />
        </View>

        <Text variant="title" numberOfLines={2}>
          {item.title}
        </Text>

        <View style={styles.bottomRow}>
          <Text variant="caption" tone={item.status === 'overdue' ? 'danger' : 'secondary'}>
            {dueLabel}
          </Text>
          {item.scoreLabel ? (
            <Text variant="label" tone="accent">
              {item.scoreLabel}
            </Text>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
