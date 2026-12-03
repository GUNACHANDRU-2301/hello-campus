import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { BottomSheet } from '../surfaces/BottomSheet';
import { Button } from './Button';

export interface DatePickerProps {
  readonly label?: string;
  readonly value: Date;
  readonly onChange: (date: Date) => void;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly testID?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

function formatDisplayDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Pure React Native calendar DatePicker sheet (100% Expo Go compatible, no native dialog drift).
 */
export function DatePicker({ label, value, onChange, disabled = false, testID }: DatePickerProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const [open, setOpen] = useState(false);
  const [cursorMonth, setCursorMonth] = useState(
    () => new Date(value.getFullYear(), value.getMonth(), 1)
  );

  const cells = useMemo(() => {
    const year = cursorMonth.getFullYear();
    const month = cursorMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const list: (Date | null)[] = Array.from({ length: firstWeekday }, () => null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      list.push(new Date(year, month, day));
    }
    return list;
  }, [cursorMonth]);

  const monthTitle = cursorMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <View style={{ gap: spacing[8] }}>
      {label ? <Text variant="label">{label}</Text> : null}

      <Pressable
        testID={testID}
        disabled={disabled}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label ?? 'Date'}: ${formatDisplayDate(value)}`}
        style={[
          styles.trigger,
          {
            minHeight: MIN_TOUCH_TARGET_DP,
            backgroundColor: disabled ? colors.surfaceMuted : colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
            paddingHorizontal: spacing[16],
            gap: spacing[12],
          },
        ]}
      >
        <Icon name="calendar" size="sm" tone="secondary" />
        <Text variant="body" style={styles.triggerText}>
          {formatDisplayDate(value)}
        </Text>
        <Icon name="chevron-down" size="sm" tone="secondary" />
      </Pressable>

      <BottomSheet visible={open} onClose={() => setOpen(false)} title={label ?? 'Choose Date'}>
        <View style={{ gap: spacing[16] }}>
          <View style={styles.monthBar}>
            <Pressable
              onPress={() =>
                setCursorMonth(new Date(cursorMonth.getFullYear(), cursorMonth.getMonth() - 1, 1))
              }
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              style={styles.navBtn}
            >
              <Icon name="chevron-left" size="md" />
            </Pressable>
            <Text variant="title">{monthTitle}</Text>
            <Pressable
              onPress={() =>
                setCursorMonth(new Date(cursorMonth.getFullYear(), cursorMonth.getMonth() + 1, 1))
              }
              accessibilityRole="button"
              accessibilityLabel="Next month"
              style={styles.navBtn}
            >
              <Icon name="chevron-right" size="md" />
            </Pressable>
          </View>

          <View style={styles.grid}>
            {WEEKDAYS.map((wd) => (
              <View key={wd} style={styles.cell}>
                <Text variant="caption" tone="secondary">
                  {wd}
                </Text>
              </View>
            ))}
            {cells.map((cellDate, idx) => {
              if (!cellDate) return <View key={`empty-${idx}`} style={styles.cell} />;
              const selected = isSameDay(cellDate, value);
              return (
                <Pressable
                  key={cellDate.toISOString()}
                  onPress={() => {
                    onChange(cellDate);
                    setOpen(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={formatDisplayDate(cellDate)}
                  accessibilityState={{ selected }}
                  style={[
                    styles.cell,
                    {
                      backgroundColor: selected ? colors.accent : 'transparent',
                      borderRadius: radii.pill,
                    },
                  ]}
                >
                  <Text variant="label" color={selected ? colors.onAccent : colors.textPrimary}>
                    {cellDate.getDate()}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Button
            label="Jump to Today"
            variant="secondary"
            fullWidth
            onPress={() => {
              const today = new Date();
              setCursorMonth(new Date(today.getFullYear(), today.getMonth(), 1));
              onChange(today);
              setOpen(false);
            }}
          />
        </View>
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
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: MIN_TOUCH_TARGET_DP,
    height: MIN_TOUCH_TARGET_DP,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: '14.285%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
