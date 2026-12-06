import {
  AnnouncementAudience,
  AnnouncementCategory,
  AnnouncementPriority,
  NotificationTargetKind,
  type PrismaClient,
} from '@prisma/client';

import { createLocalDiskStorage } from '../src/modules/files/localDiskStorage';

// Minimal valid 1x1 PNG buffer (68 bytes) with real IHDR width=1, height=1.
const TINY_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c636060f80f00010401005e2d53180000000049454e44ae426082',
  'hex'
);

/** Seeds idempotent B5 demo announcements (with authorized image & https event) + notifications. */
export async function seedDevB5Content(
  prisma: PrismaClient,
  opts: {
    readonly departmentId: string;
    readonly classId: string;
    readonly hodUserId: string;
    readonly fac1UserId: string;
    readonly fac1ProfileId: string;
    readonly stu1UserId: string;
    readonly uploadDir?: string;
  }
): Promise<void> {
  const existingDept = await prisma.announcement.findFirst({
    where: {
      targetDepartmentId: opts.departmentId,
      title: 'Annual Campus Hackathon Registration Open',
    },
    select: { id: true },
  });
  let deptAnnouncementId = existingDept?.id;

  if (!deptAnnouncementId) {
    const storage = createLocalDiskStorage(opts.uploadDir ?? './uploads');
    const savedImg = await storage.save(TINY_PNG_BUFFER, 'png');

    const bannerFile = await prisma.storedFile.create({
      data: {
        storageProvider: savedImg.storageProvider,
        storageKey: savedImg.storageKey,
        originalName: 'hackathon-poster-demo.png',
        detectedMimeType: 'image/png',
        extension: 'png',
        sizeBytes: savedImg.sizeBytes,
        sha256: savedImg.sha256,
        uploadedByUserId: opts.hodUserId,
      },
    });

    const deptAnnouncement = await prisma.announcement.create({
      data: {
        title: 'Annual Campus Hackathon Registration Open',
        body: 'Form teams of 2-4 students and register before the deadline via the official HTTPS portal.',
        category: AnnouncementCategory.CAMPUS,
        priority: AnnouncementPriority.IMPORTANT,
        audience: AnnouncementAudience.DEPARTMENT,
        targetDepartmentId: opts.departmentId,
        isPinned: true,
        registrationUrl: 'https://events.campus.edu/hackathon-2026',
        registrationDeadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        eventStart: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
        eventEnd: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000),
        venue: 'Main Auditorium',
        authorUserId: opts.hodUserId,
        images: {
          create: [
            {
              fileId: bannerFile.id,
              width: 1,
              height: 1,
              altText: 'Demo Hackathon Poster',
              sortOrder: 0,
            },
          ],
        },
      },
    });
    deptAnnouncementId = deptAnnouncement.id;

    const classAnn = await prisma.announcement.create({
      data: {
        title: 'CS101 Lab Grouping & Submission Guidelines',
        body: 'Upload single PDF reports for Graph Traversal Lab before the due timestamp.',
        category: AnnouncementCategory.ACADEMIC,
        priority: AnnouncementPriority.NORMAL,
        audience: AnnouncementAudience.CLASS,
        targetClassId: opts.classId,
        authorUserId: opts.fac1UserId,
        authorFacultyId: opts.fac1ProfileId,
      },
    });

    await prisma.announcementAuditLog.createMany({
      data: [
        {
          announcementId: deptAnnouncement.id,
          actorUserId: opts.hodUserId,
          action: 'ANNOUNCEMENT_CREATED',
          summary: 'Seeded demo department hackathon announcement',
        },
        {
          announcementId: classAnn.id,
          actorUserId: opts.fac1UserId,
          action: 'ANNOUNCEMENT_CREATED',
          summary: 'Seeded demo class lab announcement',
        },
      ],
    });

    await prisma.notification.createMany({
      data: [
        {
          userId: opts.stu1UserId,
          title: 'Annual Campus Hackathon Registration Open',
          body: 'Event scheduled at Main Auditorium. Registration open via HTTPS link.',
          targetKind: NotificationTargetKind.ANNOUNCEMENT,
          targetId: deptAnnouncement.id,
          isUnread: true,
        },
        {
          userId: opts.fac1UserId,
          title: 'Annual Campus Hackathon Registration Open',
          body: 'Department bulletin published by Dr. Demo HOD.',
          targetKind: NotificationTargetKind.ANNOUNCEMENT,
          targetId: deptAnnouncement.id,
          isUnread: true,
        },
      ],
    });
  }

  const existingAll = await prisma.announcement.findFirst({
    where: {
      audience: AnnouncementAudience.ALL,
      title: 'Mid-Semester Examination Schedule Published',
    },
    select: { id: true },
  });
  if (!existingAll) {
    const allAnn = await prisma.announcement.create({
      data: {
        title: 'Mid-Semester Examination Schedule Published',
        body: 'Carry your college ID card and check room allocations 30 minutes before exam start.',
        category: AnnouncementCategory.EXAM,
        priority: AnnouncementPriority.NORMAL,
        audience: AnnouncementAudience.ALL,
        authorUserId: opts.hodUserId,
      },
    });
    await prisma.announcementAuditLog.create({
      data: {
        announcementId: allAnn.id,
        actorUserId: opts.hodUserId,
        action: 'ANNOUNCEMENT_CREATED',
        summary: 'Seeded demo college-wide exam notice',
      },
    });
  }

  await prisma.notificationPreference.upsert({
    where: { userId: opts.stu1UserId },
    update: {},
    create: {
      userId: opts.stu1UserId,
      announcements: true,
      assignments: true,
      timetableAndAttendance: true,
    },
  });
}
