import { join } from 'node:path';

import { childPath, docPlace } from '@mandor/schema';

import { NameTakenError } from '../collection/name-taken-error.js';
import { fileExists } from '../disk/file-exists.js';
import { renameWithRetry } from '../disk/rename-with-retry.js';
import { placeInLevel, takeFromLevel } from './doc-order.js';
import { docFolderDir } from './doc-path.js';
import { FolderIntoItselfError } from './folder-into-itself-error.js';

export type DocMove = {
    /** The path of the doc or folder that moves. */
    from: string;
    /** The folder it goes into; empty is the top. */
    parent: string;
    /** The sibling it lands above; `null` the end. Absent: wherever the level puts a newcomer. */
    before?: string | null | undefined;
};

/** Where a path is: in the folder of its parent, as the file or directory of its key. */
function fileAt(root: string, workspaceId: string, parent: string, key: string): string {
    return join(docFolderDir(root, workspaceId, parent), key);
}

/** A folder cannot go into itself or into one of its own. */
function assertOutside({ from, parent }: DocMove): void {
    if (parent === from || parent.startsWith(`${from}/`)) {
        throw new FolderIntoItselfError(from);
    }
}

/** Takes the file or the directory to its new folder, and its name out of the order it left. */
async function carried(root: string, workspaceId: string, move: DocMove): Promise<void> {
    const source = docPlace(move.from);
    const arrival = fileAt(root, workspaceId, move.parent, source.key);

    assertOutside(move);

    if (await fileExists(arrival)) {
        throw new NameTakenError(childPath(move.parent, source.key));
    }

    await renameWithRetry(fileAt(root, workspaceId, source.parent, source.key), arrival);
    await takeFromLevel({ root, workspaceId, folder: source.parent }, source.key);
}

/**
 * Moves a doc or a folder, or changes its place among its siblings, and answers with the path it
 * ends at. Its name or its id stays, so nothing that points at it breaks.
 */
export async function moveDocNode(
    root: string,
    workspaceId: string,
    move: DocMove,
): Promise<string> {
    const { key, parent } = docPlace(move.from);

    if (parent !== move.parent) {
        await carried(root, workspaceId, move);
    }

    await placeInLevel({ root, workspaceId, folder: move.parent }, key, move.before);

    return childPath(move.parent, key);
}
