import React from 'react';
import { Modal as RNModal, Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export interface ModalProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly children: React.ReactNode;
  readonly footer?: React.ReactNode;
  readonly testID?: string;
}

/** Centered dialog modal with scrim, Android back support, and safe contrast. */
export function Modal({ visible, onClose, title, children, footer, testID }: ModalProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  return (
    <RNModal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={[styles.backdrop, { backgroundColor: colors.overlayScrim, padding: spacing[20] }]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close dialog"
        />
        <View
          testID={testID}
          accessibilityViewIsModal
          style={[
            styles.dialog,
            theme.elevation('lg'),
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.xl,
              padding: spacing[20],
              gap: spacing[16],
            },
          ]}
        >
          <View style={styles.header}>
            <Text variant="h3" style={styles.title}>
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close dialog"
              style={[
                styles.closeBtn,
                { minWidth: MIN_TOUCH_TARGET_DP, minHeight: MIN_TOUCH_TARGET_DP },
              ]}
            >
              <Icon name="x" size="md" tone="secondary" />
            </Pressable>
          </View>
          <View>{children}</View>
          {footer ? <View style={[styles.footer, { gap: spacing[12] }]}>{footer}</View> : null}
        </View>
      </View>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    flex: 1,
  },
  closeBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -12,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
});
