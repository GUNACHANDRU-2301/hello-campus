import type { AnnouncementAudience, AttendanceStatus, Prisma } from '@prisma/client';

import {
  insertNotificationsInTx,
  type NotificationInsertCandidate,
} from './notifications.batchInsert';

export {
  cleanupRevokedEventNotificationsTx,
  notifyEventLifecycleTx,
  resolveEventAudienceUserIdsTx,
  type EventNotificationContext,
  type EventNotificationLifecycleKind,
} from './notifications.eventHooks';
export { insertNotificationsInTx };
export type {
  NotificationInsertCandidate,
  NotificationPrefCategory,
} from './notifications.batchInsert';

const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: 'Present',
  ABSENT: 'Absent',
  LATE: 'Late',
  ON_DUTY: 'On Duty',
};

/** Resolves audience recipients for a published announcement and batch-inserts notifications. */
export async function notifyAnnouncementPublishedTx(
  tx: Prisma.TransactionClient,
  ann: {
    readonly id: string;
    readonly title: string;
    readonly body: string;
    readonly audience: AnnouncementAudience;
    readonly targetClassId: string | null;
    readonly targetClassIds?: readonly string[];
    readonly targetDepartmentId: string | null;
    readonly authorUserId: string;
    readonly publishedAt: Date;
  }
): Promise<number> {
  if (ann.publishedAt.getTime() > Date.now() + 60_000) return 0;

  const recipients = new Set<string>();
  const classIds = [
    ...new Set([...(ann.targetClassId ? [ann.targetClassId] : []), ...(ann.targetClassIds ?? [])]),
  ];
  if (ann.audience === 'CLASS' && classIds.length > 0) {
    const [students, facLinks] = await Promise.all([
      tx.studentProfile.findMany({
        where: { classId: { in: classIds } },
        select: { userId: true },
      }),
      tx.timetableSlotFaculty.findMany({
        where: { slot: { timetable: { classId: { in: classIds }, status: 'PUBLISHED' } } },
        select: { faculty: { select: { userId: true } } },
      }),
    ]);
    students.forEach((s) => recipients.add(s.userId));
    facLinks.forEach((f) => recipients.add(f.faculty.userId));
  } else if (ann.audience === 'DEPARTMENT' && ann.targetDepartmentId) {
    const [students, facDepts, hods] = await Promise.all([
      tx.studentProfile.findMany({
        where: { departmentId: ann.targetDepartmentId },
        select: { userId: true },
      }),
      tx.facultyDepartment.findMany({
        where: { departmentId: ann.targetDepartmentId },
        select: { faculty: { select: { userId: true } } },
      }),
      tx.userRoleAssignment.findMany({
        where: { scopeType: 'DEPARTMENT', scopeId: ann.targetDepartmentId },
        select: { userId: true },
      }),
    ]);
    students.forEach((s) => recipients.add(s.userId));
    facDepts.forEach((f) => recipients.add(f.faculty.userId));
    hods.forEach((h) => recipients.add(h.userId));
  } else if (ann.audience === 'ALL') {
    const users = await tx.user.findMany({ where: { isActive: true }, select: { id: true } });
    users.forEach((u) => recipients.add(u.id));
  }
  recipients.delete(ann.authorUserId);

  const preview = ann.body.replace(/\s+/g, ' ').trim().slice(0, 160);
  return insertNotificationsInTx(
    tx,
    'announcements',
    [...recipients].map((userId) => ({
      userId,
      dedupeKey: `ann:${ann.id}`,
      title: ann.title,
      body: preview,
      targetKind: 'ANNOUNCEMENT',
      targetId: ann.id,
    }))
  );
}

/** Batch-notifies enrolled class students when a new assignment is created. */
export async function notifyAssignmentCreatedTx(
  tx: Prisma.TransactionClient,
  input: {
    readonly assignmentId: string;
    readonly classId: string;
    readonly courseCode: string;
    readonly title: string;
    readonly actorUserId: string;
  }
): Promise<number> {
  const students = await tx.studentProfile.findMany({
    where: { classId: input.classId },
    select: { userId: true },
  });
  return insertNotificationsInTx(
    tx,
    'assignments',
    students
      .filter((s) => s.userId !== input.actorUserId)
      .map((s) => ({
        userId: s.userId,
        dedupeKey: `asg:${input.assignmentId}`,
        title: `New ${input.courseCode} assignment`,
        body: input.title,
        targetKind: 'ASSIGNMENT',
        targetId: input.assignmentId,
      }))
  );
}

/** Notifies a student when their assignment submission is graded (in-app hook for grading flows). */
export async function notifyAssignmentGradedTx(
  tx: Prisma.TransactionClient,
  input: {
    readonly submissionId: string;
    readonly assignmentId: string;
    readonly studentUserId: string;
    readonly courseCode: string;
    readonly title: string;
    readonly scoreLabel: string | null;
  }
): Promise<number> {
  const scorePart = input.scoreLabel ? ` (${input.scoreLabel})` : '';
  return insertNotificationsInTx(tx, 'assignments', [
    {
      userId: input.studentUserId,
      dedupeKey: `asg-graded:${input.submissionId}:${input.scoreLabel ?? 'done'}`,
      title: `${input.courseCode} assignment graded`,
      body: `${input.title}${scorePart}`,
      targetKind: 'ASSIGNMENT',
      targetId: input.assignmentId,
    },
  ]);
}

/** Batch-notifies students in the marked attendance session inside the same DB transaction. */
export async function notifyAttendanceMarkedTx(
  tx: Prisma.TransactionClient,
  input: {
    readonly sessionId: string;
    readonly courseCode: string;
    readonly sessionDate: Date;
    readonly submittedAt: Date;
    readonly action: string;
    readonly actorUserId: string;
    readonly records: readonly { readonly studentId: string; readonly status: AttendanceStatus }[];
  }
): Promise<number> {
  if (input.records.length === 0) return 0;
  const students = await tx.studentProfile.findMany({
    where: { id: { in: input.records.map((r) => r.studentId) } },
    select: { id: true, userId: true },
  });
  const userByStudentId = new Map(students.map((s) => [s.id, s.userId]));
  const dateStr = input.sessionDate.toISOString().slice(0, 10);
  const verb = input.action === 'ATTENDANCE_MARKED' ? 'marked' : 'updated';
  const suffix = input.action === 'ATTENDANCE_MARKED' ? 'marked' : input.submittedAt.toISOString();

  const items: NotificationInsertCandidate[] = [];
  for (const rec of input.records) {
    const userId = userByStudentId.get(rec.studentId);
    if (!userId || userId === input.actorUserId) continue;
    items.push({
      userId,
      dedupeKey: `att:${input.sessionId}:${suffix}`,
      title: `${input.courseCode} attendance ${verb}`,
      body: `Recorded as ${ATTENDANCE_LABELS[rec.status]} for ${dateStr}.`,
      targetKind: 'ATTENDANCE',
      targetId: input.sessionId,
    });
  }
  return insertNotificationsInTx(tx, 'timetableAndAttendance', items);
}

/** Batch-notifies class students and assigned faculty when a timetable version is published. */
export async function notifyTimetablePublishedTx(
  tx: Prisma.TransactionClient,
  input: {
    readonly timetableId: string;
    readonly classId: string;
    readonly academicTerm: string;
    readonly actorUserId: string;
  }
): Promise<number> {
  const [cls, students, facLinks] = await Promise.all([
    tx.classSection.findUnique({ where: { id: input.classId }, select: { code: true } }),
    tx.studentProfile.findMany({ where: { classId: input.classId }, select: { userId: true } }),
    tx.timetableSlotFaculty.findMany({
      where: { slot: { timetableId: input.timetableId } },
      select: { faculty: { select: { userId: true } } },
    }),
  ]);
  const recipients = new Set<string>();
  students.forEach((s) => recipients.add(s.userId));
  facLinks.forEach((f) => recipients.add(f.faculty.userId));
  recipients.delete(input.actorUserId);

  return insertNotificationsInTx(
    tx,
    'timetableAndAttendance',
    [...recipients].map((userId) => ({
      userId,
      dedupeKey: `tt:${input.timetableId}`,
      title: 'Timetable published',
      body: `${cls?.code ?? 'Class'} (${input.academicTerm}) schedule updated.`,
      targetKind: 'TIMETABLE',
      targetId: input.timetableId,
    }))
  );
}
