import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { PickedFileInfo } from '../components';
import { getApiBaseUrl } from '../config/apiConfig';
import { refreshAccessTokenOnce } from './apiClient';
import { ApiHttpError, BackendNotConnectedError } from './apiErrors';
import { getAccessToken } from './tokenStorage';

/** Appends a document-picker file cleanly to a React Native `FormData` payload. */
export function appendPickedFileToFormData(
  formData: FormData,
  fieldName: string,
  file: PickedFileInfo
): void {
  if (!file.uri) {
    throw new Error('Selected file has no readable local URI. Please pick the file again.');
  }
  formData.append(fieldName, {
    uri: file.uri,
    name: file.name,
    type: file.mimeType ?? 'application/octet-stream',
  } as unknown as Blob);
}

function buildSafeCacheFilename(rawName: string): string {
  const cleaned = rawName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  return cleaned || `campus_file_${Date.now()}`;
}

/** Downloads an authenticated backend file (no public URLs) and opens OS share/viewer sheet. */
export async function downloadAndOpenAuthorizedFile(
  relativeOrAbsoluteUrl: string,
  fileNameHint: string,
  dialogTitle: string
): Promise<{ readonly openedUrl: string; readonly message: string }> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new BackendNotConnectedError(
      'API base URL is not configured (set EXPO_PUBLIC_API_BASE_URL in mobile/.env).'
    );
  }
  const fullUrl = relativeOrAbsoluteUrl.startsWith('http')
    ? relativeOrAbsoluteUrl
    : `${baseUrl}${relativeOrAbsoluteUrl}`;

  let token = await getAccessToken();
  if (!token) {
    token = await refreshAccessTokenOnce();
  }
  if (!token) {
    throw new ApiHttpError(401, 'UNAUTHORIZED', 'Sign in again to download files.');
  }

  const destFile = new File(Paths.cache, buildSafeCacheFilename(fileNameHint));
  let downloaded: File;
  try {
    downloaded = await File.downloadFileAsync(fullUrl, destFile, {
      headers: { Authorization: `Bearer ${token}` },
      idempotent: true,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const is401 =
      (err instanceof ApiHttpError && err.statusCode === 401) || msg.includes('401');
    if (is401) {
      const nextToken = await refreshAccessTokenOnce(token);
      if (!nextToken) {
        throw new ApiHttpError(401, 'UNAUTHORIZED', 'Session expired. Please sign in again.');
      }
      downloaded = await File.downloadFileAsync(fullUrl, destFile, {
        headers: { Authorization: `Bearer ${nextToken}` },
        idempotent: true,
      });
    } else {
      throw err instanceof Error ? err : new Error('Failed to download file.');
    }
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(downloaded.uri, { dialogTitle });
  }
  return {
    openedUrl: downloaded.uri,
    message: `Downloaded "${fileNameHint}".`,
  };
}
