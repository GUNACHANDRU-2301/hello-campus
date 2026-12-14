import type { EventVisibility, Prisma } from '@prisma/client';

import { insertNotificationsInTx } from './notifications.batchInsert';

export interface EventNotificationContext {
  readonly id: string;
  readonly title: string;
  readonly venue: string;
  readonly startsAt: Date;
  readonly visibility: EventVisibility;
  readonly targetDepartmentId: string | null;
  readonly targetClassIds: readonly string[];
  readonly targetClassDepartmentIds: readonly string[];
  readonly createdByUserId: string;
  readonly version: number;
  readonly statusReason?: string | null;
}

export type EventNotificationLifecycleKind =
  | 'PUBLISHED'
  | 'UPDATED'
  | 'CANCELLED'
  | 'POSTPONED'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED';

function formatIstEventSchedule(startsAt: Date): string {
  const ist = new Date(startsAt.getTime() + 330 * 60_000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  const hh = ist.getUTCHours();
  const mm = String(ist.getUTCMinutes()).padStart(2, '0');
  const period = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${y}-${m}-${d} ${h12}:${mm} ${period} IST`;
}

/** Resolves all currently authorized user recipients for an event visibility scope. */
export async function resolveEventAudienceUserIdsTx(
  tx: Prisma.TransactionClient,
  event: Pick<
    EventNotificationContext,
    'visibility' | 'targetDepartmentId' | 'targetClassIds' | 'targetClassDepartmentIds'
  >
): Promise<readonly string[]> {
  const recipients = new Set<string>();

  if (event.visibility === 'COLLEGE') {
    const users = await tx.user.findMany({ where: { isActive: true }, select: { id: true } });
    users.forEach((u) => recipients.add(u.id));
    return [...recipients];
  }

  if (event.visibility === 'DEPARTMENT' && event.targetDepartmentId) {
    const [students, facDepts, hods] = await Promise.all([
      tx.studentProfile.findMany({
        where: { departmentId: event.targetDepartmentId, user: { isActive: true } },
        select: { userId: true },
      }),
      tx.facultyDepartment.findMany({
        where: { departmentId: event.targetDepartmentId, faculty: { user: { isActive: true } } },
        select: { faculty: { select: { userId: true } } },
      }),
      tx.userRoleAssignment.findMany({
        where: {
          scopeType: 'DEPARTMENT',
          scopeId: event.targetDepartmentId,
          user: { isActive: true },
        },
        select: { userId: true },
      }),
    ]);
    students.forEach((s) => recipients.add(s.userId));
    facDepts.forEach((f) => recipients.add(f.faculty.userId));
    hods.forEach((h) => recipients.add(h.userId));
    return [...recipients];
  }

  if (event.visibility === 'CLASS' && event.targetClassIds.length > 0) {
    const [students, facLinks, hods] = await Promise.all([
      tx.studentProfile.findMany({
        where: { classId: { in: [...event.targetClassIds] }, user: { isActive: true } },
        select: { userId: true },
      }),
      tx.timetableSlotFaculty.findMany({
        where: {
          slot: { timetable: { classId: { in: [...event.targetClassIds] }, status: 'PUBLISHED' } },
          faculty: { user: { isActive: true } },
        },
        select: { faculty: { select: { userId: true } } },
      }),
      event.targetClassDepartmentIds.length > 0
        ? tx.userRoleAssignment.findMany({
            where: {
              scopeType: 'DEPARTMENT',
              scopeId: { in: [...event.targetClassDepartmentIds] },
              user: { isActive: true },
            },
            select: { userId: true },
          })
        : Promise.resolve([]),
    ]);
    students.forEach((s) => recipients.add(s.userId));
    facLinks.forEach((f) => recipients.add(f.faculty.userId));
    hods.forEach((h) => recipients.add(h.userId));
  }

  return [...recipients];
}

async function resolveEventApproverUserIdsTx(
  tx: Prisma.TransactionClient,
  event: EventNotificationContext
): Promise<readonly string[]> {
  const deptIds =
    event.visibility === 'DEPARTMENT' && event.targetDepartmentId
      ? [event.targetDepartmentId]
      : event.visibility === 'CLASS'
        ? event.targetClassDepartmentIds
        : [];

  const [campusAdmins, hods] = await Promise.all([
    tx.userRoleAssignment.findMany({
      where: {
        role: { code: { in: ['COLLEGE_ADMIN', 'SUPER_ADMIN'] } },
        user: { isActive: true },
      },
      select: { userId: true },
    }),
    deptIds.length > 0
      ? tx.userRoleAssignment.findMany({
          where: {
            role: { code: 'DEPARTMENT_ADMIN' },
            scopeType: 'DEPARTMENT',
            scopeId: { in: [...deptIds] },
            user: { isActive: true },
          },
          select: { userId: true },
        })
      : Promise.resolve([]),
  ]);

  const approvers = new Set<string>();
  campusAdmins.forEach((a) => approvers.add(a.userId));
  hods.forEach((h) => approvers.add(h.userId));
  approvers.delete(event.createdByUserId);
  return [...approvers];
}

/** Removes pending outbox rows and in-app notifications for users who lost visibility to an event. */
export async function cleanupRevokedEventNotificationsTx(
  tx: Prisma.TransactionClient,
  eventId: string,
  allowedUserIds: readonly string[]
): Promise<void> {
  const userFilter = allowedUserIds.length > 0 ? { notIn: [...allowedUserIds] } : undefined;
  await Promise.all([
    tx.notification.deleteMany({
      where: {
        targetKind: 'EVENT',
        targetId: eventId,
        ...(userFilter ? { userId: userFilter } : {}),
      },
    }),
    tx.pushDeliveryOutbox.deleteMany({
      where: {
        targetKind: 'EVENT',
        targetId: eventId,
        status: { in: ['PENDING', 'PROCESSING'] },
        ...(userFilter ? { userId: userFilter } : {}),
      },
    }),
  ]);
}

/** Transactional, deduplicated in-app + FCM outbox emitter for campus event lifecycle transitions. */
export async function notifyEventLifecycleTx(
  tx: Prisma.TransactionClient,
  kind: EventNotificationLifecycleKind,
  actorUserId: string,
  event: EventNotificationContext
): Promise<number> {
  const whenText = formatIstEventSchedule(event.startsAt);

  if (kind === 'APPROVED' || kind === 'REJECTED') {
    if (event.createdByUserId === actorUserId) return 0;
    const isApproved = kind === 'APPROVED';
    return insertNotificationsInTx(tx, 'announcements', [
      {
        userId: event.createdByUserId,
        dedupeKey: `evt:${isApproved ? 'app' : 'rej'}:${event.id}:v${event.version}`,
        title: isApproved ? 'Event approved & published' : 'Event request needs changes',
        body: isApproved
          ? `"${event.title}" is now live (${whenText}).`
          : `"${event.title}" was returned: ${event.statusReason ?? 'Review comments in portal'}`,
        targetKind: 'EVENT',
        targetId: event.id,
      },
    ]);
  }

  if (kind === 'SUBMITTED') {
    const approvers = await resolveEventApproverUserIdsTx(tx, event);
    if (approvers.length === 0) return 0;
    return insertNotificationsInTx(
      tx,
      'announcements',
      approvers.map((userId) => ({
        userId,
        dedupeKey: `evt:sub:${event.id}:v${event.version}`,
        title: 'Event approval requested',
        body: `"${event.title}" · ${event.venue} (${whenText})`,
        targetKind: 'EVENT',
        targetId: event.id,
      }))
    );
  }

  const audienceIds = await resolveEventAudienceUserIdsTx(tx, event);
  if (kind === 'UPDATED' || kind === 'CANCELLED' || kind === 'POSTPONED') {
    const keepIds = [...new Set([...audienceIds, event.createdByUserId])];
    await cleanupRevokedEventNotificationsTx(tx, event.id, keepIds);
  }

  const recipients = audienceIds.filter((uid) => uid !== actorUserId);
  if (recipients.length === 0) return 0;

  const prefix =
    kind === 'PUBLISHED'
      ? 'pub'
      : kind === 'UPDATED'
        ? 'upd'
        : kind === 'CANCELLED'
          ? 'can'
          : 'post';
  const title =
    kind === 'PUBLISHED'
      ? `New Event: ${event.title}`
      : kind === 'UPDATED'
        ? `Event Updated: ${event.title}`
        : kind === 'CANCELLED'
          ? `Event Cancelled: ${event.title}`
          : `Event Postponed: ${event.title}`;
  const body =
    kind === 'CANCELLED'
      ? `${event.statusReason ?? 'This event has been cancelled.'}`
      : kind === 'POSTPONED'
        ? `${event.statusReason ?? 'Rescheduled'} · New schedule: ${whenText} at ${event.venue}`
        : `${whenText} · ${event.venue}`;

  return insertNotificationsInTx(
    tx,
    'announcements',
    recipients.map((userId) => ({
      userId,
      dedupeKey: `evt:${prefix}:${event.id}:v${event.version}`,
      title,
      body,
      targetKind: 'EVENT',
      targetId: event.id,
    }))
  );
}
