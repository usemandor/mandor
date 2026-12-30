import { modelNameOfFile } from '@mandor/schema';

import { treeFileNames } from '../tree/tree-entries.js';
import { treeDir } from '../tree/tree-path.js';
import type { TreeSpace } from '../tree/tree-space.js';
import { modelsSpace } from './models-space.js';

/** How many models a workspace holds, told by what its folders list: no file is opened. */
export async function countModels(root: string, workspaceId: string): Promise<number> {
    const top = treeDir(modelsSpace(root, workspaceId));
    const files = await treeFileNames(top, (file) => modelNameOfFile(file) !== undefined);

    return new Set(files.map((file) => file.toLowerCase())).size;
}

/** Whether a file of the tree already goes by a file name, in any folder and any case. */
export async function isFileTaken(space: TreeSpace, fileName: string): Promise<boolean> {
    const wanted = fileName.toLowerCase();
    const files = await treeFileNames(treeDir(space), space.kind.isFile);

    return files.some((file) => file.toLowerCase() === wanted);
}
