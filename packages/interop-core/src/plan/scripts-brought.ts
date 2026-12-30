import type { ImportPlan } from './import-plan.js';

type Entry = ImportPlan['entries'][number];

/** The script of each moment in the record of a level. */
function sourcesIn(scripts: unknown): string[] {
    if (typeof scripts !== 'object' || scripts === null) {
        return [];
    }

    return Object.values(scripts).flatMap((entry: unknown) =>
        typeof entry === 'object' &&
        entry !== null &&
        'source' in entry &&
        typeof entry.source === 'string'
            ? [entry.source]
            : [],
    );
}

/** The scripts an entry brings from another app: none when it is not marked or is Mandor's own. */
export function broughtScriptsOf({ selected, resource: written, brought }: Entry): string[] {
    // What a person added to a request is theirs, not something the document brings.
    const resource = brought ?? written;

    if (!selected || resource === null || resource.origin.kind === 'mandor') {
        return [];
    }

    return sourcesIn(resource.fields['scripts']);
}

/**
 * How many scripts of another app the entries of a plan are about to write. Each lands in the
 * editor of its moment, as it came and not yet approved.
 */
export function scriptsBrought(entries: ImportPlan['entries']): number {
    return entries.reduce((total, entry) => total + broughtScriptsOf(entry).length, 0);
}
