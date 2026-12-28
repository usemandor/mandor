import { rm } from 'node:fs/promises';

import { childPath } from '@mandor/schema';

import { FileReadError } from '../disk/file-read-error.js';
import { takeFromLevel } from './doc-order.js';
import { docFileAt, folderOfDoc } from './doc-path.js';

/**
 * Removes one doc and refuses a name that names nothing. A folder is told to remove a copy, which
 * its name alone does not reach.
 */
export async function deleteDoc(
    root: string,
    workspaceId: string,
    name: string,
    folder = folderOfDoc(root, workspaceId, name),
): Promise<void> {
    const path = docFileAt(root, workspaceId, childPath(folder, name));

    try {
        await rm(path);
    } catch (error) {
        throw new FileReadError({ path, message: String(error) });
    }

    await takeFromLevel({ root, workspaceId, folder }, name);
}
