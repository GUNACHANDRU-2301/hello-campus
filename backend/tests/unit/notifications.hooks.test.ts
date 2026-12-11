import type { Prisma } from '@prisma/client';

import {
  insertNotificationsInTx,
  notifyAnnouncementPublishedTx,
  notifyAssignmentCreatedTx,
  notifyAssignmentGradedTx,
  notifyAttendanceMarkedTx,
  notifyTimetablePublishedTx,
} from '../../src/modules/notifications/notifications.hooks';
import { mapNotificationToDto } from '../../src/modules/notifications/notifications.types';

function makeMockTx() {
  const createMany = jest.fn().mockResolvedValue({ count: 1 });
  const outboxCreateMany = jest.fn().mockResolvedValue({ count: 1 });
  const tx = {
    notificationPreference: { findMany: jest.fn().mockResolvedValue([]) },
    notification: { createMany },
    pushDeliveryOutbox: { createMany: outboxCreateMany },
    studentProfile: { findMany: jest.fn().mockResolvedValue([{ id: 's-1', userId: 'u-stu1' }]) },
    timetableSlotFaculty: {
      findMany: jest.fn().mockResolvedValue([{ faculty: { userId: 'u-fac2' } }]),
    },
    facultyDepartment: { findMany: jest.fn().mockResolvedValue([]) },
    userRoleAssignment: { findMany: jest.fn().mockResolvedValue([]) },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    classSection: { findUnique: jest.fn().mockResolvedValue({ code: 'CS-A' }) },
  };
  return { tx: tx as unknown as Prisma.TransactionClient, mocks: tx };
}

describe('Notifications batching hooks & mapper unit tests', () => {
  it('batches createMany, deduplicates recipients, and skips opted-out users per category', async () => {
    const { tx, mocks } = makeMockTx();
    mocks.notificationPreference.findMany.mockResolvedValueOnce([
      { userId: 'u-optout', announcements: false, assignments: true, timetableAndAttendance: true },
      { userId: 'u-keep', announcements: true, assignments: true, timetableAndAttendance: true },
    ]);

    await insertNotificationsInTx(tx, 'announcements', [
      {
        userId: 'u-keep',
        dedupeKey: 'k1',
        title: 'Notice',
        body: 'Hello',
        targetKind: 'ANNOUNCEMENT',
        targetId: 'a-1',
      },
      {
        userId: 'u-keep',
        dedupeKey: 'k1',
        title: 'Notice',
        body: 'Hello',
        targetKind: 'ANNOUNCEMENT',
        targetId: 'a-1',
      },
      {
        userId: 'u-optout',
        dedupeKey: 'k1',
        title: 'Notice',
        body: 'Hello',
        targetKind: 'ANNOUNCEMENT',
        targetId: 'a-1',
      },
    ]);

    expect(mocks.notification.createMany).toHaveBeenCalledTimes(1);
    expect(mocks.notification.createMany).toHaveBeenCalledWith({
      skipDuplicates: true,
      data: [
        expect.objectContaining({
          userId: 'u-keep',
          dedupeKey: 'k1',
          targetKind: 'ANNOUNCEMENT',
          targetId: 'a-1',
          isUnread: true,
        }),
      ],
    });
    expect(mocks.pushDeliveryOutbox.createMany).toHaveBeenCalledWith({
      skipDuplicates: true,
      data: [
        expect.objectContaining({
          userId: 'u-keep',
          dedupeKey: 'k1',
          targetKind: 'ANNOUNCEMENT',
          targetId: 'a-1',
        }),
      ],
    });
  });

  it('skips future scheduled announcements and triggers batched assignment, graded, attendance, and timetable hooks', async () => {
    const { tx, mocks } = makeMockTx();
    const skipped = await notifyAnnouncementPublishedTx(tx, {
      id: 'a-sched',
      title: 'Later',
      body: 'Scheduled notice',
      audience: 'CLASS',
      targetClassId: 'cls-1',
      targetDepartmentId: null,
      authorUserId: 'u-fac1',
      publishedAt: new Date(Date.now() + 3_600_000),
    });
    expect(skipped).toBe(0);
    expect(mocks.notification.createMany).not.toHaveBeenCalled();

    await notifyAssignmentCreatedTx(tx, {
      assignmentId: 'asg-1',
      classId: 'cls-1',
      courseCode: 'CS401',
      title: 'Raft Lab',
      actorUserId: 'u-fac1',
    });
    await notifyAssignmentGradedTx(tx, {
      submissionId: 'sub-1',
      assignmentId: 'asg-1',
      studentUserId: 'u-stu1',
      courseCode: 'CS401',
      title: 'Raft Lab',
      scoreLabel: '95/100',
    });
    await notifyAttendanceMarkedTx(tx, {
      sessionId: 'att-1',
      courseCode: 'CS401',
      sessionDate: new Date('2026-12-07T00:00:00Z'),
      submittedAt: new Date('2026-12-07T10:00:00Z'),
      action: 'ATTENDANCE_MARKED',
      actorUserId: 'u-fac1',
      records: [{ studentId: 's-1', status: 'ABSENT' }],
    });
    await notifyTimetablePublishedTx(tx, {
      timetableId: 'tt-1',
      classId: 'cls-1',
      academicTerm: '2026-EVEN',
      actorUserId: 'u-hod',
    });

    expect(mocks.notification.createMany).toHaveBeenCalledTimes(4);
    expect(
      mapNotificationToDto({
        id: 'n-1',
        userId: 'u-stu1',
        title: 'CS401 assignment graded',
        body: 'Raft Lab (95/100)',
        targetKind: 'ASSIGNMENT',
        targetId: 'asg-1',
        isUnread: true,
        createdAt: new Date('2026-12-07T10:00:00.000Z'),
      })
    ).toEqual({
      id: 'n-1',
      title: 'CS401 assignment graded',
      body: 'Raft Lab (95/100)',
      createdAtIso: '2026-12-07T10:00:00.000Z',
      isUnread: true,
      targetKind: 'assignment',
      targetId: 'asg-1',
    });
  });
});
