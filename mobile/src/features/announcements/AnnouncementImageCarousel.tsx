import React from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { CampusImage, Text, VStack } from '../../components';
import type { AnnouncementImageItem } from '../../repositories/types';

export function AnnouncementImageCarousel({
  images,
  onPressImage,
}: {
  readonly images: readonly AnnouncementImageItem[];
  readonly onPressImage: (index: number) => void;
}) {
  if (images.length === 0) return null;

  return (
    <VStack gap={8}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        testID="announcement-image-carousel"
        contentContainerStyle={styles.carouselRow}
      >
        {images.map((img, idx) => (
          <Pressable
            key={`${img.url}-${idx}`}
            testID={`announcement-carousel-item-${idx}`}
            onPress={() => onPressImage(idx)}
            accessibilityRole="button"
            accessibilityLabel={
              img.altText?.trim()
                ? `Zoom image: ${img.altText}`
                : `Zoom announcement image ${idx + 1}`
            }
          >
            <CampusImage
              testID={`announcement-carousel-img-${idx}`}
              uri={img.url}
              altText={img.altText}
              fallbackLabel={`Image ${idx + 1}`}
              style={styles.carouselImage}
            />
          </Pressable>
        ))}
      </ScrollView>
      <Text variant="caption" tone="secondary">
        {images.length} image(s) · Tap to zoom
      </Text>
    </VStack>
  );
}

const styles = StyleSheet.create({
  carouselRow: { gap: 12 },
  carouselImage: { width: 240, height: 160 },
});
