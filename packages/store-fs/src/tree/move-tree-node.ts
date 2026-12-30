import { join } from 'node:path';

import { childPath, docPlace } from '@mandor/schema';

import { NameTakenError } from '../collection/name-taken-error.js';
import { fileExists } from '../disk/file-exists.js';
import { renameWithRetry } from '../disk/rename-with-retry.js';
import { FolderIntoItselfError } from './folder-into-itself-error.js';
import { placeInTreeLevel, takeFromTreeLevel } from './tree-order.js';
import { treeFolderDir } from './tree-path.js';
import type { TreeSpace } from './tree-space.js';

export type TreeMove = {
    /** The path of the file or folder that moves. */
    from: string;
    /** The folder it goes into; empty is the top. */
    parent: string;
    /** The sibling it lands above; `null` the end. Absent: wherever the level puts a newcomer. */
    before?: string | null | undefined;
};

/** Where a path is: in the folder of its parent, as the file or directory of its key. */
function fileAt(space: TreeSpace, parent: string, key: string): string {
    return join(treeFolderDir(space, parent), key);
}

/** A folder cannot go into itself or into one of its own. */
function assertOutside({ from, parent }: TreeMove): void {
    if (parent === from || parent.startsWith(`${from}/`)) {
        throw new FolderIntoItselfError(from);
    }
}

/** Takes the file or the directory to its new folder, and its name out of the order it left. */
async function carried(space: TreeSpace, move: TreeMove): Promise<void> {
    const source = docPlace(move.from);
    const arrival = fileAt(space, move.parent, source.key);

    assertOutside(move);

    if (await fileExists(arrival)) {
        throw new NameTakenError(childPath(move.parent, source.key));
    }

    await renameWithRetry(fileAt(space, source.parent, source.key), arrival);
    await takeFromTreeLevel(space, source.parent, source.key);
}

/**
 * Moves a file or a folder, or changes its place among its siblings, and answers with the path it
 * ends at. Its name or its id stays, so nothing that points at it breaks.
 */
export async function moveTreeNode(space: TreeSpace, move: TreeMove): Promise<string> {
    const { key, parent } = docPlace(move.from);

    if (parent !== move.parent) {
        await carried(space, move);
    }

    await placeInTreeLevel(space, move.parent, key, move.before);

    return childPath(move.parent, key);
}
