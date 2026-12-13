import type { Prisma } from '@prisma/client';

import { insertNotificationsInTx } from '../notifications/notifications.batchInsert';

/** Batch-notifies substitute, original faculty, and class students on substitution create/cancel. */
export async function notifySubstitutionChangedTx(
  tx: Prisma.TransactionClient,
  input: {
    readonly substitutionId: string;
    readonly action: 'CREATED' | 'CANCELLED';
    readonly classId: string;
    readonly classCode: string;
    readonly dateStr: string;
    readonly periodLabel: string;
    readonly courseTitle: string;
    readonly originalFacultyUserId: string;
    readonly substituteFacultyUserId: string;
    readonly substituteFacultyName: string;
    readonly actorUserId: string;
  }
): Promise<number> {
  const students = await tx.studentProfile.findMany({
    where: { classId: input.classId },
    select: { userId: true },
  });
  const recipients = new Set<string>([
    input.originalFacultyUserId,
    input.substituteFacultyUserId,
    ...students.map((s) => s.userId),
  ]);
  recipients.delete(input.actorUserId);

  const verb = input.action === 'CREATED' ? 'assigned' : 'cancelled';
  const title = `Substitute ${verb}: ${input.classCode} ${input.periodLabel}`;
  const body =
    input.action === 'CREATED'
      ? `${input.substituteFacultyName} will cover ${input.courseTitle} on ${input.dateStr}.`
      : `Substitution for ${input.courseTitle} on ${input.dateStr} was cancelled.`;
  const keyPrefix = `sub:${input.substitutionId}:${input.action.toLowerCase()}:${Date.now()}`;

  return insertNotificationsInTx(
    tx,
    'timetableAndAttendance',
    [...recipients].map((userId) => ({
      userId,
      dedupeKey: keyPrefix,
      title,
      body,
      targetKind: 'TIMETABLE',
      targetId: input.classId,
    }))
  );
}
