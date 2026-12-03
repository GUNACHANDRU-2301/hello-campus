import type { AnnouncementItemModel, NotificationItemModel } from '../../repositories/types';

export const ANNOUNCEMENTS_DEV_SAMPLE_MARKER = 'ANNOUNCEMENTS_DEV_SAMPLE_MARKER';

// Tiny 1x1 PNG placeholders generated locally (zero external image URLs).
const LOCAL_LIME_PLACEHOLDER_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mPc+v9/PQAIBQMDd3B48AAAAABJRU5ErkJggg==';
const LOCAL_DARK_PLACEHOLDER_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNcv379fwAHcgM72cS03wAAAABJRU5ErkJggg==';

export interface AnnouncementsSamplePayload {
  readonly announcements: readonly AnnouncementItemModel[];
  readonly notifications: readonly NotificationItemModel[];
}

function hoursOffsetIso(hoursOffset: number): string {
  return new Date(Date.now() + hoursOffset * 60 * 60 * 1000).toISOString();
}

/**
 * Returns dev-only generic Announcements & Notifications sample data ONLY when `__DEV__` is true.
 * Uses locally embedded placeholder images (no external image URLs); excluded from release bundles.
 */
export function getDevAnnouncementsSample(): AnnouncementsSamplePayload | null {
  if (!__DEV__) {
    return null;
  }

  const announcements: readonly AnnouncementItemModel[] = [
    {
      id: `${ANNOUNCEMENTS_DEV_SAMPLE_MARKER}-a1`,
      title: 'Sample Pinned Academic Bulletin',
      body: 'Pinned sample bulletin covering Day-Order schedule verification, workshop registration, and venue information.',
      category: 'academic',
      priority: 'important',
      publishedAtIso: hoursOffsetIso(-6),
      isUnread: true,
      isPinned: true,
      audience: 'all',
      images: [
        {
          url: LOCAL_LIME_PLACEHOLDER_PNG,
          width: 1200,
          height: 800,
          altText: 'Sample workshop banner placeholder 1',
        },
        {
          url: LOCAL_DARK_PLACEHOLDER_PNG,
          width: 1200,
          height: 800,
          altText: 'Sample schedule overview placeholder 2',
        },
      ],
      registrationUrl: 'https://events.example.invalid/sample-workshop',
      registrationDeadlineIso: hoursOffsetIso(72),
      eventStartIso: hoursOffsetIso(96),
      eventEndIso: hoursOffsetIso(98),
      venue: 'Sample Auditorium A',
    },
    {
      id: `${ANNOUNCEMENTS_DEV_SAMPLE_MARKER}-a2`,
      title: 'Sample Urgent Campus Notice',
      body: 'Urgent sample maintenance alert for Building A laboratory rooms between 14:00 and 16:00.',
      category: 'urgent',
      priority: 'urgent',
      publishedAtIso: hoursOffsetIso(-2),
      isUnread: true,
      isPinned: false,
      audience: 'department',
    },
    {
      id: `${ANNOUNCEMENTS_DEV_SAMPLE_MARKER}-a3`,
      title: 'Sample Exam Window Information',
      body: 'Sample notice with a closed registration deadline for verification.',
      category: 'exam',
      priority: 'important',
      publishedAtIso: hoursOffsetIso(-28),
      isUnread: false,
      isPinned: false,
      audience: 'all',
      registrationUrl: 'https://events.example.invalid/closed-session',
      registrationDeadlineIso: hoursOffsetIso(-4),
    },
    {
      id: `${ANNOUNCEMENTS_DEV_SAMPLE_MARKER}-a4`,
      title: 'Sample Subject A Workshop',
      body: 'Normal priority sample campus workshop announcement for Subject A students.',
      category: 'campus',
      priority: 'normal',
      publishedAtIso: hoursOffsetIso(-60),
      isUnread: false,
      isPinned: false,
      audience: 'class',
    },
  ];

  const notifications: readonly NotificationItemModel[] = [
    {
      id: `${ANNOUNCEMENTS_DEV_SAMPLE_MARKER}-n1`,
      title: 'Urgent Campus Notice Posted',
      body: 'Building A laboratory alert from Campus Administration.',
      createdAtIso: hoursOffsetIso(-2),
      isUnread: true,
      targetKind: 'announcement',
      targetId: `${ANNOUNCEMENTS_DEV_SAMPLE_MARKER}-a2`,
    },
    {
      id: `${ANNOUNCEMENTS_DEV_SAMPLE_MARKER}-n2`,
      title: 'New Resource Uploaded',
      body: 'Subject A notes uploaded in Materials.',
      createdAtIso: hoursOffsetIso(-4),
      isUnread: true,
      targetKind: 'materials',
    },
    {
      id: `${ANNOUNCEMENTS_DEV_SAMPLE_MARKER}-n3`,
      title: 'Assignment Deadline Reminder',
      body: 'Sample Assignment 1 due in 2 days.',
      createdAtIso: hoursOffsetIso(-27),
      isUnread: false,
      targetKind: 'assignment',
    },
    {
      id: `${ANNOUNCEMENTS_DEV_SAMPLE_MARKER}-n4`,
      title: 'Attendance Threshold Summary',
      body: 'Review Subject B standing in Attendance.',
      createdAtIso: hoursOffsetIso(-75),
      isUnread: false,
      targetKind: 'attendance',
    },
  ];

  return { announcements, notifications };
}
