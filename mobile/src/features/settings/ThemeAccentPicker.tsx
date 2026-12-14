import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Divider, HStack, Icon, Tag, Text, VStack } from '../../components';
import {
  ACCENT_COLOR_PRESETS,
  DEFAULT_ACCENT_COLOR_ID,
  getAccentPreset,
  MIN_TOUCH_TARGET_DP,
  useTheme,
} from '../../theme';

/**
 * Interactive 8-color circular swatch selector, Reset to Default action, and live accent preview
 * nested inside Settings -> Appearance alongside Light / Dark / System mode.
 */
export function ThemeAccentPicker() {
  const { theme, accentId, resolvedMode, setAccentId, resetAccentColor } = useTheme();
  const { colors, radii, spacing } = theme;
  const selectedPreset = getAccentPreset(accentId);
  const isDefaultAccent = accentId === DEFAULT_ACCENT_COLOR_ID;

  return (
    <VStack gap={16} testID="settings-accent-picker">
      <Divider />

      <HStack justify="space-between" wrap="wrap" gap={8}>
        <VStack gap={4}>
          <Text variant="label">Theme Color</Text>
          <Text variant="caption" tone="secondary" testID="settings-accent-active-label">
            {selectedPreset.name} · {resolvedMode === 'dark' ? 'Dark' : 'Light'}
          </Text>
        </VStack>

        <Pressable
          testID="settings-accent-reset"
          disabled={isDefaultAccent}
          onPress={resetAccentColor}
          accessibilityRole="button"
          accessibilityLabel="Reset theme color to default Original Lime"
          accessibilityState={{ disabled: isDefaultAccent }}
          hitSlop={8}
          style={[
            styles.resetBtn,
            {
              borderColor: isDefaultAccent ? colors.border : colors.accentBorder,
              backgroundColor: isDefaultAccent ? colors.surfaceMuted : colors.accentSubtle,
              borderRadius: radii.pill,
              paddingHorizontal: spacing[12],
              paddingVertical: spacing[4],
              opacity: isDefaultAccent ? 0.55 : 1,
            },
          ]}
        >
          <Text variant="caption" color={isDefaultAccent ? colors.textSecondary : colors.accentText}>
            Reset to Default
          </Text>
        </Pressable>
      </HStack>

      <View
        testID="settings-accent-swatch-grid"
        accessibilityRole="radiogroup"
        accessibilityLabel="Theme Color presets"
        style={[styles.swatchGrid, { gap: spacing[8] }]}
      >
        {ACCENT_COLOR_PRESETS.map((preset) => {
          const isSelected = preset.id === accentId;
          return (
            <Pressable
              key={preset.id}
              testID={`accent-swatch-${preset.id}`}
              onPress={() => setAccentId(preset.id)}
              accessibilityRole="radio"
              accessibilityLabel={preset.name}
              accessibilityState={{ selected: isSelected, checked: isSelected }}
              style={[
                styles.swatchHitArea,
                {
                  borderColor: isSelected ? colors.textPrimary : 'transparent',
                  borderRadius: radii.pill,
                },
              ]}
            >
              <View
                style={[
                  styles.swatchCircle,
                  {
                    backgroundColor: preset.hex,
                    borderColor: isSelected ? colors.surface : colors.borderStrong,
                  },
                ]}
              >
                {isSelected ? (
                  <View testID={`accent-swatch-check-${preset.id}`}>
                    <Icon name="check" size="sm" color={preset.onAccent} strokeWidth={2.75} />
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      <View
        testID="settings-accent-live-preview"
        style={[
          styles.previewBox,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.accentBorder,
            borderRadius: radii.lg,
            padding: spacing[12],
            gap: spacing[12],
          },
        ]}
      >
        <HStack justify="space-between" wrap="wrap" gap={8}>
          <Tag
            testID="accent-preview-tag"
            label="Live Preview"
            tone="lime"
            icon="sparkles"
            size="sm"
          />
          <Text variant="caption" color={colors.accentText}>
            {selectedPreset.name}
          </Text>
        </HStack>

        <View
          testID="accent-preview-progress-track"
          style={[
            styles.progressTrack,
            { backgroundColor: colors.border, borderRadius: radii.pill },
          ]}
        >
          <View
            testID="accent-preview-progress-fill"
            style={[
              styles.progressFill,
              {
                width: '78%',
                backgroundColor: colors.accent,
                borderRadius: radii.pill,
              },
            ]}
          />
        </View>

        <HStack justify="space-between" gap={8}>
          <View
            testID="accent-preview-button"
            style={[
              styles.previewCta,
              {
                backgroundColor: colors.accent,
                borderColor: colors.accentPressed,
                borderRadius: radii.pill,
                paddingHorizontal: spacing[12],
                paddingVertical: spacing[8],
                gap: spacing[4],
              },
            ]}
          >
            <Icon name="check-circle-2" size="xs" color={colors.onAccent} />
            <Text variant="caption" color={colors.onAccent}>
              Active Control
            </Text>
          </View>
          <Text variant="caption" tone="secondary">
            Instant preview · Offline ready
          </Text>
        </HStack>
      </View>
    </VStack>
  );
}

const styles = StyleSheet.create({
  resetBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  swatchHitArea: {
    width: MIN_TOUCH_TARGET_DP,
    height: MIN_TOUCH_TARGET_DP,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchCircle: {
    width: 36,
    height: 36,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBox: {
    borderWidth: 1.5,
  },
  progressTrack: {
    height: 8,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  previewCta: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
});
