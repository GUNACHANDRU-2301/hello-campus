import React from 'react';
import { Modal as RNModal, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export interface BottomSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title?: string;
  readonly children: React.ReactNode;
  readonly contentStyle?: ViewStyle;
  readonly testID?: string;
}

/**
 * Safe-area and Android back-button aware modal bottom sheet.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  children,
  contentStyle,
  testID,
}: BottomSheetProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { colors, radii, spacing } = theme;

  return (
    <RNModal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlayScrim }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close sheet"
        />
        <View
          testID={testID}
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderTopLeftRadius: radii.xl,
              borderTopRightRadius: radii.xl,
              paddingTop: spacing[12],
              paddingHorizontal: spacing[20],
              paddingBottom: Math.max(spacing[24], insets.bottom + spacing[16]),
            },
            contentStyle,
          ]}
        >
          <View
            style={[
              styles.handle,
              {
                backgroundColor: colors.borderStrong,
                borderRadius: radii.pill,
                marginBottom: spacing[12],
              },
            ]}
          />
          {title ? (
            <View style={[styles.header, { marginBottom: spacing[16] }]}>
              <Text variant="h3" style={styles.headerTitle}>
                {title}
              </Text>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={[
                  styles.closeBtn,
                  { minWidth: MIN_TOUCH_TARGET_DP, minHeight: MIN_TOUCH_TARGET_DP },
                ]}
              >
                <Icon name="x" size="md" tone="secondary" />
              </Pressable>
            </View>
          ) : null}
          {children}
        </View>
      </View>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    borderTopWidth: 1,
    maxHeight: '85%',
  },
  handle: {
    width: 40,
    height: 4,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    flex: 1,
  },
  closeBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -12,
  },
});
