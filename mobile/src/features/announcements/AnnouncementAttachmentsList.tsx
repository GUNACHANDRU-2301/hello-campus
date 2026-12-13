import React, { useState } from 'react';

import { downloadAndOpenAuthorizedFile } from '../../api/fileTransfer';
import {
  Banner,
  Card,
  Icon,
  type IconName,
  ListItem,
  SectionHeader,
  Text,
  VStack,
  useToast,
} from '../../components';
import type { AnnouncementAttachmentItem } from '../../repositories/types';

function resolveAttachmentIcon(fileName: string): IconName {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.xlsx')) return 'file-spreadsheet';
  if (lower.endsWith('.pptx')) return 'presentation';
  if (lower.endsWith('.pdf') || lower.endsWith('.docx')) return 'file-text';
  return 'file';
}

export function AnnouncementAttachmentsList({
  attachments,
}: {
  readonly attachments: readonly AnnouncementAttachmentItem[];
}) {
  const { showToast } = useToast();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (attachments.length === 0) return null;

  const handleOpen = async (att: AnnouncementAttachmentItem) => {
    setDownloadError(null);
    setDownloadingId(att.fileId);
    try {
      const res = await downloadAndOpenAuthorizedFile(
        att.downloadUrl,
        att.fileName,
        att.fileName
      );
      showToast({ tone: 'success', message: res.message });
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not download attachment.';
      setDownloadError(msg);
      showToast({ tone: 'danger', message: msg });
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <VStack gap={8} testID="announcement-attachments-section">
      <SectionHeader
        title="Attachments"
        subtitle={`${attachments.length} file${attachments.length > 1 ? 's' : ''}`}
      />
      {downloadError ? (
        <Banner
          testID="announcement-attachment-download-error"
          tone="danger"
          title="Could not open attachment"
          message={downloadError}
        />
      ) : null}
      <Card variant="outlined" padding={12}>
        {attachments.map((att, idx) => (
          <ListItem
            key={att.id}
            testID={`announcement-attachment-item-${idx}`}
            title={att.fileName}
            subtitle={
              downloadingId === att.fileId ? 'Downloading...' : att.sizeLabel
            }
            leadingIcon={resolveAttachmentIcon(att.fileName)}
            trailing={<Icon name="download" size="sm" tone="secondary" />}
            disabled={downloadingId !== null}
            onPress={() => void handleOpen(att)}
          />
        ))}
      </Card>
      <Text variant="caption" tone="secondary">
        Files open via authenticated campus download.
      </Text>
    </VStack>
  );
}
