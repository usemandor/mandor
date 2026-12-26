import type { ImportPlan } from '@mandor/interop-core';

type Entry = ImportPlan['entries'][number];

/** How many scripts the record of a level holds: one per moment that has one. */
function countIn(scripts: unknown): number {
    if (typeof scripts !== 'object' || scripts === null) {
        return 0;
    }

    return Object.values(scripts).filter((entry) => typeof entry === 'object' && entry !== null)
        .length;
}

/** The scripts an entry brings from another app: none when it is not marked or is Mandor's own. */
function broughtBy({ selected, resource }: Entry): number {
    if (!selected || resource === null || resource.origin.kind === 'mandor') {
        return 0;
    }

    return countIn(resource.fields['scripts']);
}

/**
 * How many scripts of another app the entries of a plan are about to write. Each lands in the
 * editor of its moment, as it came and not yet approved.
 */
export function scriptsBrought(entries: ImportPlan['entries']): number {
    return entries.reduce((total, entry) => total + broughtBy(entry), 0);
}
