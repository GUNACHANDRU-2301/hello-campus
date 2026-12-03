import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import {
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, HStack, Logo, VStack } from '../../components';
import {
  ONBOARDING_SLIDES,
  OnboardingSlideCard,
  type OnboardingSlideData,
} from '../../features/auth/OnboardingSlideCard';
import type { AuthStackParamList } from '../../navigation/types';
import { useUiStore } from '../../store/uiStore';
import { useTheme } from '../../theme';

type Props = NativeStackScreenProps<AuthStackParamList, 'Onboarding'>;

/**
 * Screen 1: Branded 3-slide skippable onboarding intro.
 */
export function OnboardingScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const dismissOnboarding = useUiStore((s) => s.dismissOnboarding);
  const listRef = useRef<FlatList<OnboardingSlideData>>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const { colors, radii, spacing } = theme;
  const isLastSlide = activeIndex >= ONBOARDING_SLIDES.length - 1;

  const finishOnboarding = useCallback(() => {
    dismissOnboarding();
    navigation.replace('Login');
  }, [dismissOnboarding, navigation]);

  const handleNext = useCallback(() => {
    if (isLastSlide) {
      finishOnboarding();
      return;
    }
    const nextIndex = activeIndex + 1;
    setActiveIndex(nextIndex);
    listRef.current?.scrollToIndex({ index: nextIndex, animated: true });
  }, [activeIndex, finishOnboarding, isLastSlide]);

  const handleMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (width <= 0) return;
      const next = Math.round(event.nativeEvent.contentOffset.x / width);
      const bounded = Math.max(0, Math.min(ONBOARDING_SLIDES.length - 1, next));
      setActiveIndex(bounded);
    },
    [width]
  );

  return (
    <SafeAreaView
      testID="onboarding-screen"
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <HStack
        justify="space-between"
        style={{ paddingHorizontal: spacing[20], paddingTop: spacing[12], minHeight: 56 }}
      >
        <Logo variant="full" size={26} enforceClearSpace={false} />
        <Button
          label="Skip"
          variant="ghost"
          size="md"
          onPress={finishOnboarding}
          accessibilityLabel="Skip onboarding"
          testID="onboarding-skip"
        />
      </HStack>

      <FlatList
        ref={listRef}
        data={ONBOARDING_SLIDES}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        onMomentumScrollEnd={handleMomentumEnd}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        renderItem={({ item }) => <OnboardingSlideCard slide={item} width={width} />}
        style={styles.carousel}
      />

      <VStack gap={20} style={{ paddingHorizontal: spacing[20], paddingBottom: spacing[24] }}>
        <HStack
          justify="center"
          gap={8}
          accessibilityLabel={`Slide ${activeIndex + 1} of ${ONBOARDING_SLIDES.length}`}
        >
          {ONBOARDING_SLIDES.map((slide, idx) => {
            const active = idx === activeIndex;
            return (
              <View
                key={slide.id}
                testID={`onboarding-dot-${idx}`}
                style={{
                  height: 8,
                  width: active ? 24 : 8,
                  borderRadius: radii.pill,
                  backgroundColor: active ? colors.accent : colors.borderStrong,
                }}
              />
            );
          })}
        </HStack>

        <Button
          label={isLastSlide ? 'Get Started' : 'Next'}
          variant="primary"
          size="lg"
          fullWidth
          rightIcon={isLastSlide ? 'check' : 'chevron-right'}
          onPress={handleNext}
          testID="onboarding-next"
        />
      </VStack>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  carousel: {
    flex: 1,
  },
});
