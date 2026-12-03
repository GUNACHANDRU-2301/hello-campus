import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export interface PickedFileInfo {
  readonly name: string;
  readonly sizeLabel: string;
  readonly uri?: string;
  readonly mimeType?: string;
}

export interface FilePickerProps {
  readonly label?: string;
  readonly placeholder?: string;
  readonly helperText?: string;
  readonly error?: string;
  readonly selectedFile?: PickedFileInfo | null;
  readonly onPick: () => void;
  readonly onClear?: () => void;
  readonly disabled?: boolean;
  readonly testID?: string;
}

/**
 * Controlled attachment picker card/pill (adapter-agnostic for Expo Go & tests).
 */
export function FilePicker({
  label,
  placeholder = 'Choose file to attach',
  helperText,
  error,
  selectedFile,
  onPick,
  onClear,
  disabled = false,
  testID,
}: FilePickerProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const hasError = Boolean(error);

  return (
    <View style={{ gap: spacing[8] }}>
      {label ? (
        <Text variant="label" tone={hasError ? 'danger' : 'primary'}>
          {label}
        </Text>
      ) : null}

      <Pressable
        testID={testID}
        disabled={disabled}
        onPress={onPick}
        accessibilityRole="button"
        accessibilityLabel={selectedFile ? `Selected file ${selectedFile.name}` : placeholder}
        style={[
          styles.dropzone,
          {
            minHeight: MIN_TOUCH_TARGET_DP + 8,
            backgroundColor: colors.surface,
            borderColor: hasError ? colors.semantic.danger.fg : colors.borderStrong,
            borderRadius: radii.lg,
            paddingHorizontal: spacing[16],
            paddingVertical: spacing[12],
            gap: spacing[12],
            opacity: disabled ? 0.55 : 1,
          },
        ]}
      >
        <View
          style={[
            styles.iconBox,
            {
              width: spacing[40],
              height: spacing[40],
              borderRadius: radii.md,
              backgroundColor: selectedFile ? colors.accent : colors.surfaceMuted,
            },
          ]}
        >
          <Icon
            name={selectedFile ? 'file-text' : 'upload'}
            size="md"
            color={selectedFile ? colors.onAccent : colors.textPrimary}
          />
        </View>

        <View style={styles.textCol}>
          <Text variant="title" numberOfLines={1}>
            {selectedFile ? selectedFile.name : placeholder}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {selectedFile ? selectedFile.sizeLabel : (helperText ?? 'PDF, DOCX, or slides')}
          </Text>
        </View>

        {selectedFile && onClear ? (
          <Pressable
            onPress={onClear}
            accessibilityRole="button"
            accessibilityLabel="Remove attached file"
            hitSlop={8}
            style={styles.clearBtn}
          >
            <Icon name="x" size="sm" tone="secondary" />
          </Pressable>
        ) : null}
      </Pressable>

      {error ? (
        <Text variant="caption" tone="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dropzone: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  iconBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  clearBtn: {
    width: MIN_TOUCH_TARGET_DP,
    height: MIN_TOUCH_TARGET_DP,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -12,
  },
});
