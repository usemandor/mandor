import { rm, rmdir } from 'node:fs/promises';
import { join } from 'node:path';

import { isMissing } from '../disk/is-missing.js';

/** `workspaces/<id>/collections`: what hangs below it are folders of the tree; it is not one. */
const COLLECTIONS_DEPTH = 3;

const NOT_EMPTY: ReadonlySet<unknown> = new Set(['ENOTEMPTY', 'EEXIST']);

/** Whether the folder is gone: one that holds something is left where it is. */
async function goneIfEmpty(folder: string): Promise<boolean> {
    try {
        await rmdir(folder);
    } catch (error) {
        if (isMissing(error)) {
            return true;
        }

        if (error instanceof Error && 'code' in error && NOT_EMPTY.has(error.code)) {
            return false;
        }

        throw error;
    }

    return true;
}

/**
 * Removes one file of the repo and, in a collection tree, every folder that leaves empty, up to
 * `collections/`, which stays. Git keeps no folder, so one left empty would be a row that only
 * this machine shows, with no file to give it a name.
 */
export async function removeRepoFile(root: string, path: string): Promise<void> {
    const segments = path.split('/');
    const [top, , tree] = segments;

    await rm(join(root, path), { force: true });

    if (top !== 'workspaces' || tree !== 'collections') {
        return;
    }

    for (let depth = segments.length - 1; depth > COLLECTIONS_DEPTH; depth -= 1) {
        if (!(await goneIfEmpty(join(root, ...segments.slice(0, depth))))) {
            return;
        }
    }
}
