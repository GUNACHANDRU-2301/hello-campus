import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput as RNTextInput,
  type TextInputProps as RNTextInputProps,
  View,
} from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { Icon, type IconName } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export interface TextInputProps extends Omit<RNTextInputProps, 'style'> {
  readonly label?: string;
  readonly helperText?: string;
  readonly error?: string;
  readonly leftIcon?: IconName;
  readonly isPassword?: boolean;
  readonly containerTestID?: string;
}

/**
 * Themed form input with label, helper/error states, and built-in password toggle.
 */
export function TextInput({
  label,
  helperText,
  error,
  leftIcon,
  isPassword = false,
  editable = true,
  secureTextEntry,
  containerTestID,
  ...rest
}: TextInputProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing, typography } = theme;
  const [focused, setFocused] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);

  const hasError = Boolean(error);
  const shouldHide = (isPassword || secureTextEntry) && !passwordVisible;
  const borderColor = hasError
    ? colors.semantic.danger.fg
    : focused
      ? colors.borderStrong
      : colors.border;

  return (
    <View testID={containerTestID} style={{ gap: spacing[8] }}>
      {label ? (
        <Text variant="label" tone={hasError ? 'danger' : 'primary'}>
          {label}
        </Text>
      ) : null}

      <View
        style={[
          styles.fieldRow,
          {
            minHeight: MIN_TOUCH_TARGET_DP,
            backgroundColor: editable ? colors.surface : colors.surfaceMuted,
            borderColor,
            borderWidth: focused || hasError ? 1.5 : 1,
            borderRadius: radii.lg,
            paddingHorizontal: spacing[16],
            gap: spacing[8],
          },
        ]}
      >
        {leftIcon ? (
          <Icon name={leftIcon} size="sm" tone={hasError ? 'danger' : 'secondary'} />
        ) : null}

        <RNTextInput
          editable={editable}
          secureTextEntry={shouldHide}
          placeholderTextColor={colors.textDisabled}
          selectionColor={colors.accentText}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          accessibilityLabel={rest.accessibilityLabel ?? label}
          style={[
            styles.input,
            typography.body,
            {
              color: editable ? colors.textPrimary : colors.textDisabled,
              paddingVertical: spacing[12],
            },
          ]}
          {...rest}
        />

        {isPassword ? (
          <Pressable
            onPress={() => setPasswordVisible((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
            hitSlop={8}
            style={[
              styles.eyeBtn,
              { minWidth: MIN_TOUCH_TARGET_DP, minHeight: MIN_TOUCH_TARGET_DP },
            ]}
          >
            <Icon name={passwordVisible ? 'eye-off' : 'eye'} size="sm" tone="secondary" />
          </Pressable>
        ) : null}
      </View>

      {hasError ? (
        <View style={[styles.msgRow, { gap: spacing[4] }]}>
          <Icon name="alert-circle" size="xs" tone="danger" />
          <Text variant="caption" tone="danger">
            {error}
          </Text>
        </View>
      ) : helperText ? (
        <Text variant="caption" tone="secondary">
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
  },
  eyeBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -12,
  },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
