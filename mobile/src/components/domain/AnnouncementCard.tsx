import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { AnnouncementItemModel, AnnouncementPriority } from '../../repositories/types';
import { useTheme } from '../../theme';
import { isDeadlinePassed, isSafeHttpsUrl } from '../../utils/urlValidator';
import { Badge } from '../primitives/Badge';
import { CampusImage } from '../primitives/CampusImage';
import { Tag, type TagTone } from '../primitives/Tag';
import { Text } from '../primitives/Text';
import { Card } from '../surfaces/Card';

export interface AnnouncementCardProps {
  readonly item: AnnouncementItemModel;
  readonly timeLabel: string;
  readonly onPress?: () => void;
  readonly testID?: string;
}

const PRIORITY_META: Record<
  Exclude<AnnouncementPriority, 'normal'>,
  {
    readonly label: string;
    readonly tone: TagTone;
    readonly icon: 'alert-circle' | 'alert-triangle';
  }
> = {
  urgent: { label: 'Urgent', tone: 'danger', icon: 'alert-circle' },
  important: { label: 'Important', tone: 'warning', icon: 'alert-triangle' },
  high: { label: 'Priority', tone: 'warning', icon: 'alert-triangle' },
};

/** Campus announcement card with thumbnail, pinned/priority/register tags, and unread dot. */
export function AnnouncementCard({ item, timeLabel, onPress, testID }: AnnouncementCardProps) {
  const { theme } = useTheme();
  const { spacing } = theme;
  const priorityMeta = item.priority !== 'normal' ? PRIORITY_META[item.priority] : null;
  const leadImage = item.images?.[0];
  const attachmentCount = item.attachments?.length ?? 0;
  const showRegisterTag =
    isSafeHttpsUrl(item.registrationUrl) && !isDeadlinePassed(item.registrationDeadlineIso);

  return (
    <Card
      testID={testID}
      variant="elevated"
      padding={16}
      onPress={onPress}
      accessibilityLabel={`${item.isUnread ? 'Unread announcement: ' : ''}${item.isPinned ? 'Pinned: ' : ''}${item.title}`}
    >
      <View style={{ gap: spacing[12] }}>
        <View style={styles.topRow}>
          <View style={[styles.tagsRow, { gap: spacing[8] }]}>
            {item.isPinned ? <Tag label="Pinned" tone="lime" icon="sparkles" size="sm" /> : null}
            <Tag label={item.category.toUpperCase()} tone="neutral" size="sm" />
            {priorityMeta ? (
              <Tag
                label={priorityMeta.label}
                tone={priorityMeta.tone}
                icon={priorityMeta.icon}
                size="sm"
              />
            ) : null}
            {showRegisterTag ? (
              <Tag label="Register" tone="info" icon="external-link" size="sm" />
            ) : null}
            {attachmentCount > 0 ? (
              <Tag
                label={`${attachmentCount} file${attachmentCount > 1 ? 's' : ''}`}
                tone="neutral"
                icon="file"
                size="sm"
              />
            ) : null}
          </View>
          <View style={[styles.rightMeta, { gap: spacing[8] }]}>
            {item.isUnread ? <Badge dot tone="accent" /> : null}
            <Text variant="caption" tone="secondary">
              {timeLabel}
            </Text>
          </View>
        </View>

        <View style={[styles.contentRow, { gap: spacing[12] }]}>
          {leadImage ? (
            <CampusImage
              testID={testID ? `${testID}-thumb` : undefined}
              uri={leadImage.url}
              altText={leadImage.altText}
              fallbackLabel={item.title}
              style={styles.thumb}
            />
          ) : null}
          <View style={[styles.textCol, { gap: spacing[4] }]}>
            <Text variant="title" numberOfLines={2}>
              {item.title}
            </Text>
            <Text variant="bodySmall" tone="secondary" numberOfLines={2}>
              {item.body}
            </Text>
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  tagsRow: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  rightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  thumb: {
    width: 68,
    height: 68,
  },
  textCol: {
    flex: 1,
  },
});
