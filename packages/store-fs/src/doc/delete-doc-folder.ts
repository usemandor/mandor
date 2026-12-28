import { rm } from 'node:fs/promises';

import { docPlace, segmentsOf } from '@mandor/schema';

import { takeFromLevel } from './doc-order.js';
import { docFolderDir } from './doc-path.js';

/**
 * Removes a folder of docs with everything in it. There is no bin: what brings the work back is
 * the history of the origin.
 */
export async function deleteDocFolder(
    root: string,
    workspaceId: string,
    path: string,
): Promise<void> {
    // `segmentsOf` refuses the empty path: the docs themselves are never one folder to delete.
    segmentsOf(path);

    const { parent, key } = docPlace(path);

    await rm(docFolderDir(root, workspaceId, path), { force: true, recursive: true });
    await takeFromLevel({ root, workspaceId, folder: parent }, key);
}
