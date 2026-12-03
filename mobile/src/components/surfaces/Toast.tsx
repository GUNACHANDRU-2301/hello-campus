import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../theme';
import { Icon, type IconName } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export type ToastTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export interface ToastOptions {
  readonly message: string;
  readonly tone?: ToastTone;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly durationMs?: number;
}

export interface ToastProps extends ToastOptions {
  readonly visible: boolean;
  readonly onDismiss: () => void;
  readonly testID?: string;
}

const TONE_ICON: Record<ToastTone, IconName> = {
  neutral: 'info',
  success: 'check-circle-2',
  warning: 'alert-triangle',
  danger: 'alert-circle',
  info: 'info',
};

/** Pill-shaped floating snackbar/toast notification. */
export function Toast({
  visible,
  message,
  tone = 'neutral',
  actionLabel,
  onAction,
  onDismiss,
  testID,
}: ToastProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { colors, radii, spacing } = theme;

  if (!visible) return null;

  const palette =
    tone === 'neutral'
      ? { bg: colors.brand.black, fg: colors.brand.offWhite, border: colors.borderStrong }
      : colors.semantic[tone];

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          bottom: Math.max(spacing[24], insets.bottom + spacing[16]),
          paddingHorizontal: spacing[16],
        },
      ]}
    >
      <View
        testID={testID}
        accessibilityRole="alert"
        style={[
          styles.pill,
          theme.elevation('md'),
          {
            backgroundColor: palette.bg,
            borderColor: palette.border,
            borderRadius: radii.pill,
            paddingHorizontal: spacing[16],
            paddingVertical: spacing[12],
            gap: spacing[8],
          },
        ]}
      >
        <Icon name={TONE_ICON[tone]} size="sm" color={palette.fg} />
        <Text variant="bodySmall" color={palette.fg} style={styles.msg} numberOfLines={2}>
          {message}
        </Text>
        {actionLabel && onAction ? (
          <Pressable
            onPress={onAction}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            hitSlop={8}
          >
            <Text variant="label" color={tone === 'neutral' ? colors.brand.lime : palette.fg}>
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss toast"
          hitSlop={8}
        >
          <Icon name="x" size="xs" color={palette.fg} />
        </Pressable>
      </View>
    </View>
  );
}

interface ToastContextValue {
  readonly showToast: (options: ToastOptions) => void;
  readonly hideToast: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { readonly children: React.ReactNode }) {
  const [current, setCurrent] = useState<ToastOptions | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hideToast = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setCurrent(null);
  }, []);

  const showToast = useCallback((options: ToastOptions) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setCurrent(options);
    const duration = options.durationMs ?? 3200;
    timerRef.current = setTimeout(() => setCurrent(null), duration);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const value = useMemo(() => ({ showToast, hideToast }), [showToast, hideToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {current ? <Toast visible {...current} onDismiss={hideToast} /> : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a ToastProvider');
  return ctx;
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    maxWidth: 460,
    width: '100%',
  },
  msg: {
    flex: 1,
  },
});
