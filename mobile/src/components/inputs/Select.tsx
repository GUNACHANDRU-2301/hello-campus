import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { Divider } from '../primitives/Divider';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { BottomSheet } from '../surfaces/BottomSheet';

export interface SelectOption<T extends string = string> {
  readonly label: string;
  readonly value: T;
  readonly subtitle?: string;
}

export interface SelectProps<T extends string = string> {
  readonly label?: string;
  readonly placeholder?: string;
  readonly value?: T;
  readonly options: readonly SelectOption<T>[];
  readonly onChange: (value: T) => void;
  readonly error?: string;
  readonly disabled?: boolean;
  readonly testID?: string;
}

/** Select trigger paired with a themed BottomSheet picker. */
export function Select<T extends string = string>({
  label,
  placeholder = 'Select option',
  value,
  options,
  onChange,
  error,
  disabled = false,
  testID,
}: SelectProps<T>) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const [open, setOpen] = useState(false);

  const selected = options.find((opt) => opt.value === value);

  return (
    <View style={{ gap: spacing[8] }}>
      {label ? (
        <Text variant="label" tone={error ? 'danger' : 'primary'}>
          {label}
        </Text>
      ) : null}

      <Pressable
        testID={testID}
        disabled={disabled}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${selected?.label ?? placeholder}` : placeholder}
        accessibilityState={{ disabled, expanded: open }}
        style={[
          styles.trigger,
          {
            minHeight: MIN_TOUCH_TARGET_DP,
            backgroundColor: disabled ? colors.surfaceMuted : colors.surface,
            borderColor: error ? colors.semantic.danger.fg : colors.border,
            borderRadius: radii.lg,
            paddingHorizontal: spacing[16],
            gap: spacing[8],
            opacity: disabled ? 0.55 : 1,
          },
        ]}
      >
        <Text variant="body" tone={selected ? 'primary' : 'disabled'} style={styles.triggerText}>
          {selected?.label ?? placeholder}
        </Text>
        <Icon name="chevron-down" size="sm" tone="secondary" />
      </Pressable>

      {error ? (
        <Text variant="caption" tone="danger">
          {error}
        </Text>
      ) : null}

      <BottomSheet visible={open} onClose={() => setOpen(false)} title={label ?? placeholder}>
        <FlatList
          data={options}
          keyExtractor={(item) => item.value}
          ItemSeparatorComponent={() => <Divider />}
          renderItem={({ item }) => {
            const isSelected = item.value === value;
            return (
              <Pressable
                onPress={() => {
                  onChange(item.value);
                  setOpen(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                style={[
                  styles.option,
                  {
                    minHeight: MIN_TOUCH_TARGET_DP,
                    paddingVertical: spacing[12],
                    paddingHorizontal: spacing[8],
                    gap: spacing[12],
                  },
                ]}
              >
                <View style={styles.optionText}>
                  <Text variant="title" tone={isSelected ? 'accent' : 'primary'}>
                    {item.label}
                  </Text>
                  {item.subtitle ? (
                    <Text variant="bodySmall" tone="secondary">
                      {item.subtitle}
                    </Text>
                  ) : null}
                </View>
                {isSelected ? <Icon name="check" size="md" tone="accent" /> : null}
              </Pressable>
            );
          }}
        />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  triggerText: {
    flex: 1,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  optionText: {
    flex: 1,
  },
});
