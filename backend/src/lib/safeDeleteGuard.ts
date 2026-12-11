import { ConflictError } from '../errors/AppError';

export interface ReferenceBlocker {
  readonly label: string;
  readonly pluralLabel?: string;
  readonly count: number;
}

export interface DeletedEntityResult {
  readonly deletedId: string;
  readonly code: string;
  readonly name: string;
}

/** Formats non-zero referencing entity counts into human-readable labels. */
export function formatReferenceBlockers(items: readonly ReferenceBlocker[]): readonly string[] {
  return items
    .filter((item) => item.count > 0)
    .map((item) => {
      const noun = item.count === 1 ? item.label : (item.pluralLabel ?? `${item.label}s`);
      return `${item.count} ${noun}`;
    });
}

/** Throws HTTP 409 naming every referencing blocker and advising deactivation instead. */
export function throwIfReferenced(
  entityLabel: 'department' | 'class',
  code: string,
  name: string,
  items: readonly ReferenceBlocker[]
): void {
  const blockers = formatReferenceBlockers(items);
  if (blockers.length === 0) return;
  throw new ConflictError(
    `Cannot delete ${entityLabel} ${code} (${name}) because it is referenced by ${blockers.join(', ')}. Deactivate it instead.`
  );
}
