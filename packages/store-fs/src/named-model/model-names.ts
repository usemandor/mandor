import { modelFileName } from '@mandor/schema';

import { treeFileNames } from '../tree/tree-entries.js';
import { treeDir } from '../tree/tree-path.js';
import type { TreeSpace } from '../tree/tree-space.js';

/** Whether a model of the workspace already goes by a name, in any folder and any case. */
export async function isModelNameTaken(space: TreeSpace, name: string): Promise<boolean> {
    const wanted = modelFileName(name).toLowerCase();
    const files = await treeFileNames(treeDir(space), space.kind.isFile);

    return files.some((file) => file.toLowerCase() === wanted);
}
