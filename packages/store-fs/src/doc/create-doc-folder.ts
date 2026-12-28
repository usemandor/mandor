import { mkdir } from 'node:fs/promises';

import { childPath, slugSchema } from '@mandor/schema';

import { writeRefusal } from '../disk/write-refusal.js';
import { writeDocLevel } from './doc-level.js';
import { placeInLevel } from './doc-order.js';
import { docFolderDir, docsDir } from './doc-path.js';

/** What the caller chose before the folder existed: the id it is filed under and its name. */
type NewDocFolder = { id: string; name: string };

/** The directory and name of a new folder, not yet told to the order of its parent. */
export async function makeDocFolder(
    root: string,
    workspaceId: string,
    parent: string,
    folder: NewDocFolder,
): Promise<string> {
    const id = slugSchema.parse(folder.id);
    const path = childPath(parent, id);
    const dir = docFolderDir(root, workspaceId, path);

    await mkdir(docsDir(root, workspaceId), { recursive: true });

    try {
        // Not recursive: a parent that is gone is a refusal, never a folder made again.
        await mkdir(dir);
    } catch (error) {
        throw writeRefusal(error, path);
    }

    await writeDocLevel(root, workspaceId, path, { name: folder.name });

    return path;
}

/** Makes an empty folder of docs under `parent` and answers with the path it took. */
export async function createDocFolder(
    root: string,
    workspaceId: string,
    parent: string,
    folder: NewDocFolder,
): Promise<string> {
    const path = await makeDocFolder(root, workspaceId, parent, folder);

    await placeInLevel({ root, workspaceId, folder: parent }, folder.id);

    return path;
}
