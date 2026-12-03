import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { MaterialItemModel } from '../../repositories/types';
import { useTheme } from '../../theme';
import { IconButton } from '../inputs/IconButton';
import { Icon, type IconName } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Card } from '../surfaces/Card';

export interface MaterialItemProps {
  readonly item: MaterialItemModel;
  readonly dateLabel: string;
  readonly onOpen: () => void;
  readonly testID?: string;
}

const FILE_ICON: Record<MaterialItemModel['fileType'], IconName> = {
  pdf: 'file-text',
  slides: 'presentation',
  doc: 'file',
  sheet: 'file-spreadsheet',
  link: 'link-2',
};

/** Course material row with file-type icon and open/download action. */
export function MaterialItem({ item, dateLabel, onOpen, testID }: MaterialItemProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  return (
    <Card
      testID={testID}
      variant="outlined"
      padding={12}
      onPress={onOpen}
      accessibilityLabel={`${item.title}, ${item.courseCode}, ${item.sizeLabel}`}
    >
      <View style={[styles.row, { gap: spacing[12] }]}>
        <View
          style={[
            styles.iconBox,
            {
              width: spacing[48],
              height: spacing[48],
              borderRadius: radii.md,
              backgroundColor: colors.surfaceMuted,
            },
          ]}
        >
          <Icon name={FILE_ICON[item.fileType]} size="md" tone="accent" />
        </View>

        <View style={[styles.textCol, { gap: spacing[4] }]}>
          <Text variant="title" numberOfLines={1}>
            {item.title}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {item.courseCode} · {item.sizeLabel} · {dateLabel}
          </Text>
        </View>

        <IconButton
          icon={item.fileType === 'link' ? 'external-link' : 'download'}
          variant="surface"
          accessibilityLabel={`Open ${item.title}`}
          onPress={onOpen}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
});
