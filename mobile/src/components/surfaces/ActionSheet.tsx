import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { Divider } from '../primitives/Divider';
import { Icon, type IconName } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { BottomSheet } from './BottomSheet';

export interface ActionSheetOption {
  readonly id: string;
  readonly label: string;
  readonly icon?: IconName;
  readonly destructive?: boolean;
  readonly onPress: () => void;
}

export interface ActionSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title?: string;
  readonly options: readonly ActionSheetOption[];
  readonly cancelLabel?: string;
  readonly testID?: string;
}

/** Bottom-anchored action list with optional destructive items and cancel row. */
export function ActionSheet({
  visible,
  onClose,
  title,
  options,
  cancelLabel = 'Cancel',
  testID,
}: ActionSheetProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} testID={testID}>
      <View style={{ gap: spacing[8] }}>
        <View
          style={{
            backgroundColor: colors.surfaceMuted,
            borderRadius: radii.lg,
            borderWidth: 1,
            borderColor: colors.border,
            overflow: 'hidden',
          }}
        >
          {options.map((opt, idx) => (
            <React.Fragment key={opt.id}>
              {idx > 0 ? <Divider /> : null}
              <Pressable
                onPress={() => {
                  onClose();
                  opt.onPress();
                }}
                accessibilityRole="button"
                accessibilityLabel={opt.label}
                style={({ pressed }) => [
                  styles.optionRow,
                  {
                    minHeight: MIN_TOUCH_TARGET_DP,
                    paddingHorizontal: spacing[16],
                    paddingVertical: spacing[12],
                    gap: spacing[12],
                    backgroundColor: pressed ? colors.border : 'transparent',
                  },
                ]}
              >
                {opt.icon ? (
                  <Icon name={opt.icon} size="md" tone={opt.destructive ? 'danger' : 'primary'} />
                ) : null}
                <Text variant="title" tone={opt.destructive ? 'danger' : 'primary'}>
                  {opt.label}
                </Text>
              </Pressable>
            </React.Fragment>
          ))}
        </View>

        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={cancelLabel}
          style={({ pressed }) => [
            styles.cancelBtn,
            {
              minHeight: MIN_TOUCH_TARGET_DP,
              borderRadius: radii.lg,
              backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Text variant="title" tone="secondary">
            {cancelLabel}
          </Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cancelBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
