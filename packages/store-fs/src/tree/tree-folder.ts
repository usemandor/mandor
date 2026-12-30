import { mkdir, rm, stat } from 'node:fs/promises';

import { childPath, docPlace, segmentsOf, slugSchema } from '@mandor/schema';

import { writeRefusal } from '../disk/write-refusal.js';
import { writeTreeLevel } from './tree-level.js';
import { appendToTreeLevel, takeFromTreeLevel } from './tree-order.js';
import { treeDir, treeFolderDir } from './tree-path.js';
import type { TreeSpace } from './tree-space.js';

/** What the caller chose before the folder existed: the id it is filed under and its name. */
export type NewTreeFolder = { id: string; name: string };

/** The directory and name of a new folder, not yet told to the order of its parent. */
export async function makeTreeFolder(
    space: TreeSpace,
    parent: string,
    folder: NewTreeFolder,
): Promise<string> {
    const id = slugSchema.parse(folder.id);
    const path = childPath(parent, id);
    const dir = treeFolderDir(space, path);

    await mkdir(treeDir(space), { recursive: true });

    try {
        // Not recursive: a parent that is gone is a refusal, never a folder made again.
        await mkdir(dir);
    } catch (error) {
        throw writeRefusal(error, path);
    }

    await writeTreeLevel(space, path, { name: folder.name });

    return path;
}

/** Makes an empty folder under `parent` and answers with the path it took. */
export async function createTreeFolder(
    space: TreeSpace,
    parent: string,
    folder: NewTreeFolder,
): Promise<string> {
    const path = await makeTreeFolder(space, parent, folder);

    await appendToTreeLevel(space, parent, [folder.id]);

    return path;
}

/** Gives a folder another name. Its id, and so its path, stays. */
export async function renameTreeFolder(
    space: TreeSpace,
    path: string,
    name: string,
): Promise<void> {
    // `segmentsOf` refuses the empty path: the top has no name to change.
    segmentsOf(path);
    await stat(treeFolderDir(space, path));
    await writeTreeLevel(space, path, { name });
}

/**
 * Removes a folder with everything in it. There is no bin: what brings the work back is the
 * history of the origin.
 */
export async function deleteTreeFolder(space: TreeSpace, path: string): Promise<void> {
    // `segmentsOf` refuses the empty path: the top is never one folder to delete.
    segmentsOf(path);

    const { parent, key } = docPlace(path);

    await rm(treeFolderDir(space, path), { force: true, recursive: true });
    await takeFromTreeLevel(space, parent, key);
}
