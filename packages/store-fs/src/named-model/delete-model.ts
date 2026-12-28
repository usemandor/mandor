import { rm } from 'node:fs/promises';

import { childPath, modelFileName } from '@mandor/schema';

import { FileReadError } from '../disk/file-read-error.js';
import { takeFromTreeLevel } from '../tree/tree-order.js';
import { folderOfTreeFile, treeFileAt } from '../tree/tree-path.js';
import { modelsSpace } from './models-space.js';

/** Removes one model. What calls it is left as it was, and is told it is missing. */
export async function deleteModel(root: string, workspaceId: string, name: string): Promise<void> {
    const space = modelsSpace(root, workspaceId);
    const fileName = modelFileName(name);
    const folder = folderOfTreeFile(space, fileName);
    const path = treeFileAt(space, childPath(folder, fileName));

    try {
        await rm(path);
    } catch (error) {
        throw new FileReadError({ path, message: String(error) });
    }

    await takeFromTreeLevel(space, folder, fileName);
}
