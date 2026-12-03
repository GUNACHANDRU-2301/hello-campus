import * as DocumentPicker from 'expo-document-picker';

import type { PickedFileInfo } from '../../components';

/** Formats byte counts into a compact human-readable file size label. */
export function formatFileSizeLabel(bytes?: number | null): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return 'Unknown size';
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${Math.round(bytes)} B`;
}

/**
 * Opens the Expo Go–compatible system document picker.
 * Returns `null` when the user cancels or picks nothing (never invents stub files).
 */
export async function pickDocumentFile(
  type: string | string[] = '*/*'
): Promise<PickedFileInfo | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type,
    multiple: false,
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  if (!asset || !asset.name) {
    return null;
  }

  return {
    name: asset.name,
    sizeLabel: formatFileSizeLabel(asset.size),
    ...(asset.uri ? { uri: asset.uri } : {}),
    ...(asset.mimeType ? { mimeType: asset.mimeType } : {}),
  };
}
