import type { NotificationTargetKind, Prisma } from '@prisma/client';

export type NotificationPrefCategory = 'announcements' | 'assignments' | 'timetableAndAttendance';

export interface NotificationInsertCandidate {
  readonly userId: string;
  readonly dedupeKey: string;
  readonly title: string;
  readonly body: string;
  readonly targetKind: NotificationTargetKind;
  readonly targetId: string;
}

/** Inserts unique in-app notifications in a single batched `createMany` honoring user preferences. */
export async function insertNotificationsInTx(
  tx: Prisma.TransactionClient,
  category: NotificationPrefCategory,
  candidates: readonly NotificationInsertCandidate[]
): Promise<number> {
  const byUser = new Map<string, NotificationInsertCandidate>();
  for (const item of candidates) {
    if (!item.userId || byUser.has(item.userId)) continue;
    byUser.set(item.userId, item);
  }
  const userIds = [...byUser.keys()];
  if (userIds.length === 0) return 0;

  const prefs = await tx.notificationPreference.findMany({
    where: { userId: { in: userIds } },
    select: {
      userId: true,
      announcements: true,
      assignments: true,
      timetableAndAttendance: true,
    },
  });
  const optedOut = new Set(prefs.filter((p) => p[category] === false).map((p) => p.userId));
  const data = [...byUser.values()]
    .filter((item) => !optedOut.has(item.userId))
    .map((item) => ({
      userId: item.userId,
      dedupeKey: item.dedupeKey.slice(0, 180),
      title: item.title.slice(0, 180),
      body: item.body.slice(0, 400),
      targetKind: item.targetKind,
      targetId: item.targetId,
      isUnread: true,
    }));

  if (data.length === 0) return 0;
  const res = await tx.notification.createMany({ data, skipDuplicates: true });

  const outboxClient = (
    tx as unknown as {
      readonly pushDeliveryOutbox?: {
        createMany(args: { data: unknown; skipDuplicates: boolean }): Promise<unknown>;
      };
    }
  ).pushDeliveryOutbox;
  if (outboxClient) {
    await outboxClient.createMany({
      data: data.map((item) => ({
        userId: item.userId,
        dedupeKey: item.dedupeKey,
        title: item.title,
        body: item.body,
        targetKind: item.targetKind,
        targetId: item.targetId,
      })),
      skipDuplicates: true,
    });
  }

  return res.count;
}
