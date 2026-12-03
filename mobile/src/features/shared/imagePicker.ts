import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import type { AnnouncementImageItem } from '../../repositories/types';

export const MAX_ANNOUNCEMENT_IMAGES = 5;
export const MAX_ANNOUNCEMENT_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_UPLOAD_WIDTH_PX = 1600;

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

export interface ImagePickBatchResult {
  readonly images: readonly AnnouncementImageItem[];
  readonly error: string | null;
}

function resolveSaveFormat(
  mimeType?: string | null,
  fileName?: string | null,
  uri?: string
): ImageManipulator.SaveFormat | null {
  const mime = mimeType?.toLowerCase().trim();
  if (mime) {
    if (!ALLOWED_MIME_TYPES.has(mime)) return null;
    if (mime === 'image/png') return ImageManipulator.SaveFormat.PNG;
    if (mime === 'image/webp') return ImageManipulator.SaveFormat.WEBP;
    return ImageManipulator.SaveFormat.JPEG;
  }

  const candidate = (fileName ?? uri ?? '').split('?')[0] ?? '';
  const ext = candidate.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_EXTENSIONS.has(ext)) return null;
  if (ext === 'png') return ImageManipulator.SaveFormat.PNG;
  if (ext === 'webp') return ImageManipulator.SaveFormat.WEBP;
  return ImageManipulator.SaveFormat.JPEG;
}

/**
 * Picks up to `remainingSlots` JPG/PNG/WEBP images (max 5 MB each) via Expo Go-compatible
 * `expo-image-picker`, resizing and compressing via `expo-image-manipulator` before upload.
 */
export async function pickAndCompressAnnouncementImages(
  remainingSlots: number
): Promise<ImagePickBatchResult> {
  if (remainingSlots <= 0) {
    return { images: [], error: `Maximum ${MAX_ANNOUNCEMENT_IMAGES} images allowed.` };
  }

  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    return { images: [], error: 'Photo library permission is required to attach images.' };
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: remainingSlots,
    quality: 0.9,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { images: [], error: null };
  }

  const picked: AnnouncementImageItem[] = [];
  const errors: string[] = [];

  for (const asset of result.assets) {
    if (picked.length >= remainingSlots) {
      errors.push(`Only ${MAX_ANNOUNCEMENT_IMAGES} images can be attached.`);
      break;
    }

    const format = resolveSaveFormat(asset.mimeType, asset.fileName, asset.uri);
    if (!format) {
      errors.push('Only JPG, PNG, and WEBP images are allowed.');
      continue;
    }

    if (typeof asset.fileSize === 'number' && asset.fileSize > MAX_ANNOUNCEMENT_IMAGE_BYTES) {
      errors.push('Each image must be 5 MB or smaller.');
      continue;
    }

    const targetWidth =
      asset.width && asset.width > MAX_UPLOAD_WIDTH_PX ? MAX_UPLOAD_WIDTH_PX : undefined;
    const manipulated = await ImageManipulator.manipulateAsync(
      asset.uri,
      targetWidth ? [{ resize: { width: targetWidth } }] : [],
      { compress: 0.8, format }
    );

    picked.push({
      url: manipulated.uri,
      width: manipulated.width,
      height: manipulated.height,
      altText: '',
    });
  }

  return {
    images: picked,
    error: errors.length > 0 ? Array.from(new Set(errors)).join(' ') : null,
  };
}
