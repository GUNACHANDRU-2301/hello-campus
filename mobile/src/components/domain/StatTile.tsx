import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme';
import { Icon, type IconName } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Card } from '../surfaces/Card';

export interface StatTileProps {
  readonly label: string;
  readonly value: string;
  readonly hint?: string;
  readonly icon?: IconName;
  readonly tone?: 'default' | 'darkAccent';
  readonly testID?: string;
}

/** Compact metric tile; `darkAccent` renders key stat in lime #B8F500 on dark surface. */
export function StatTile({ label, value, hint, icon, tone = 'default', testID }: StatTileProps) {
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const isDarkTile = tone === 'darkAccent';

  return (
    <Card
      testID={testID}
      variant={isDarkTile ? 'darkAccent' : 'elevated'}
      padding={16}
      style={styles.tile}
    >
      <View style={{ gap: spacing[8] }}>
        <View style={styles.headerRow}>
          <Text variant="caption" color={isDarkTile ? colors.brand.offWhite : colors.textSecondary}>
            {label}
          </Text>
          {icon ? (
            <Icon
              name={icon}
              size="sm"
              color={isDarkTile ? colors.brand.lime : colors.accentText}
            />
          ) : null}
        </View>
        <Text variant="h1" color={isDarkTile ? colors.brand.lime : colors.textPrimary}>
          {value}
        </Text>
        {hint ? (
          <Text variant="caption" color={isDarkTile ? colors.brand.offWhite : colors.textSecondary}>
            {hint}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minWidth: 140,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
