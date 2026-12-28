import { stat } from 'node:fs/promises';

import { segmentsOf } from '@mandor/schema';

import { writeDocLevel } from './doc-level.js';
import { docFolderDir } from './doc-path.js';

/** Gives a folder of docs another name. Its id, and so its path, stays. */
export async function renameDocFolder(
    root: string,
    workspaceId: string,
    path: string,
    name: string,
): Promise<void> {
    // `segmentsOf` refuses the empty path: the top has no name to change.
    segmentsOf(path);
    await stat(docFolderDir(root, workspaceId, path));
    await writeDocLevel(root, workspaceId, path, { name });
}
