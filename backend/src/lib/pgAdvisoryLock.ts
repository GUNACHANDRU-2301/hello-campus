import { createHash } from 'node:crypto';

import type { Prisma } from '@prisma/client';

/** Derives a deterministic signed 64-bit PostgreSQL advisory lock key from a canonical string. */
export function derivePgAdvisoryLockId(key: string): bigint {
  return createHash('sha256').update(key).digest().readBigInt64BE(0);
}

/** Canonical lock key serializing attendance and substitution writes for a slot on a date. */
export function slotDateLockKey(slotId: string, dateStr: string): string {
  return `att-sub:slot:${slotId}:${dateStr}`;
}

/** Canonical lock key serializing substitution assignments for a faculty member on a date. */
export function facultyDateLockKey(facultyId: string, dateStr: string): string {
  return `att-sub:faculty:${facultyId}:${dateStr}`;
}

/** Canonical lock key serializing class deletion against concurrent child writes (students/timetables). */
export function classLifecycleLockKey(classId: string): string {
  return `class:lifecycle:${classId}`;
}

/**
 * Acquires transaction-scoped PostgreSQL advisory locks in strict ascending numeric order
 * so concurrent multi-lock transactions cannot deadlock and PgBouncer pools stay safe.
 */
export async function acquireSortedAdvisoryXactLocks(
  tx: Prisma.TransactionClient,
  lockKeys: readonly string[]
): Promise<void> {
  const uniqueIds = [...new Set(lockKeys.filter((k) => k.length > 0).map(derivePgAdvisoryLockId))];
  uniqueIds.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  for (const lockId of uniqueIds) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockId}::bigint)`;
  }
}
