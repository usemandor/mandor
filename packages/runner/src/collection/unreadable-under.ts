import { relative, sep } from 'node:path';

import { collectionDir, isLevelFile, type LoadWarning } from '@mandor/store-fs';

import type { CollectionRun } from './collection-run.js';
import { underTarget } from './run-targets.js';
import { type RunPlace, withoutRoot } from './without-root.js';

type Unreadable = CollectionRun['unreadable'][number];

const YAML = /\.yaml$/;

/** The place of a file in the collections: its path below them, `/` separated, no extension. */
function idOf(dir: string, file: string): string {
    return relative(dir, file).split(sep).join('/').replace(YAML, '');
}

/**
 * The items under a target the tree could not read, named by their place in the collections and
 * the name they carry, or the last part of their place when they carry none. The file of a level
 * is not one: only the levels a run sends from count, and `unreadableAbove` names those.
 */
export function unreadableUnder(
    warnings: readonly LoadWarning[],
    place: RunPlace,
    target: string,
): Unreadable[] {
    const dir = collectionDir(place.root, place.workspaceId);

    return warnings
        .filter(({ path }) => !isLevelFile(path))
        .map((warning) => ({ ...warning, id: idOf(dir, warning.path) }))
        .filter(({ id }) => underTarget(id, target))
        .map(({ id, name, message }) => ({
            id,
            name: name ?? id.slice(id.lastIndexOf('/') + 1),
            message: withoutRoot(message, place),
        }));
}
