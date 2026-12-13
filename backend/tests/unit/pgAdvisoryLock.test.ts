import type { Prisma } from '@prisma/client';

import {
  acquireSortedAdvisoryXactLocks,
  derivePgAdvisoryLockId,
  facultyDateLockKey,
  slotDateLockKey,
} from '../../src/lib/pgAdvisoryLock';

describe('PostgreSQL Advisory Lock Helpers', () => {
  it('derives deterministic signed 64-bit lock IDs from canonical slot and faculty keys', () => {
    const idA = derivePgAdvisoryLockId(slotDateLockKey('slot-1', '2026-12-14'));
    const idB = derivePgAdvisoryLockId(slotDateLockKey('slot-1', '2026-12-14'));
    const idC = derivePgAdvisoryLockId(facultyDateLockKey('fac-1', '2026-12-14'));

    expect(idA).toBe(idB);
    expect(idA).not.toBe(idC);
    expect(typeof idA).toBe('bigint');
    expect(idA >= -(1n << 63n) && idA < (1n << 63n)).toBe(true);
  });

  it('deduplicates keys and acquires advisory locks in strict ascending numeric order', async () => {
    const acquiredIds: bigint[] = [];
    const fakeTx = {
      $executeRaw: (_strings: TemplateStringsArray, ...values: unknown[]) => {
        acquiredIds.push(values[0] as bigint);
        return Promise.resolve(1);
      },
    } as unknown as Prisma.TransactionClient;

    const k1 = slotDateLockKey('slot-a', '2026-12-14');
    const k2 = facultyDateLockKey('fac-z', '2026-12-14');
    const k3 = facultyDateLockKey('fac-b', '2026-12-14');

    await acquireSortedAdvisoryXactLocks(fakeTx, [k2, k1, k3, k1, '']);
    const expected = [...new Set([k1, k2, k3].map(derivePgAdvisoryLockId))].sort((a, b) =>
      a < b ? -1 : a > b ? 1 : 0
    );

    expect(acquiredIds).toEqual(expected);
  });
});
