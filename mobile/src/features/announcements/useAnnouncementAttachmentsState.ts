import { useState } from 'react';

import type { PickedAnnouncementAttachment } from '../../repositories/types';
import { pickDocumentFile } from '../shared/documentPicker';

export const MAX_MOBILE_ANNOUNCEMENT_ATTACHMENTS = 5;

const ALLOWED_PICKER_MIMES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg',
  'image/png',
];

const ALLOWED_EXTS = new Set(['pdf', 'docx', 'xlsx', 'pptx', 'jpg', 'jpeg', 'png']);

function parseMbSize(sizeLabel: string): number {
  const m = /^(\d+(?:\.\d+)?)\s*MB$/i.exec(sizeLabel.trim());
  return m ? Number(m[1]) : 0;
}

export function useAnnouncementAttachmentsState() {
  const [attachments, setAttachments] = useState<readonly PickedAnnouncementAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  const pickAttachment = async () => {
    setAttachmentError(null);
    if (attachments.length >= MAX_MOBILE_ANNOUNCEMENT_ATTACHMENTS) {
      setAttachmentError(`Maximum ${MAX_MOBILE_ANNOUNCEMENT_ATTACHMENTS} attachments allowed.`);
      return;
    }
    try {
      const picked = await pickDocumentFile(ALLOWED_PICKER_MIMES);
      if (!picked) return;
      const ext = picked.name.split('.').pop()?.toLowerCase() ?? '';
      if (!ALLOWED_EXTS.has(ext)) {
        setAttachmentError('Allowed file types: PDF, DOCX, XLSX, PPTX, JPG, PNG.');
        return;
      }
      if (parseMbSize(picked.sizeLabel) > 10) {
        setAttachmentError('Each attachment must be 10 MB or smaller.');
        return;
      }
      setAttachments((prev) => [...prev, picked].slice(0, MAX_MOBILE_ANNOUNCEMENT_ATTACHMENTS));
    } catch {
      setAttachmentError('Could not select document. Please try again.');
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
    setAttachmentError(null);
  };

  const resetAttachments = () => {
    setAttachments([]);
    setAttachmentError(null);
  };

  return {
    attachments,
    attachmentError,
    pickAttachment,
    removeAttachment,
    resetAttachments,
  };
}
