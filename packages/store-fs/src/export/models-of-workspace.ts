import { parseModelFile } from '@mandor/schema';
import { modelSaidOf, type WorkspaceModel } from '@mandor/interop-core';

import { inGroups } from '../disk/in-groups.js';
import { readDocument } from '../disk/read-document.js';
import { modelsSpace } from '../named-model/models-space.js';
import { readFolderTree } from '../tree/read-tree.js';
import { leavesOfTree } from '../tree/tree-leaves.js';
import { treeFileAt } from '../tree/tree-path.js';

/**
 * Every model in the order the tree reads, with its schema as written and the folders it is in.
 * A file nobody can read says nothing to carry, so it stays.
 */
export async function modelsOfWorkspace(
    root: string,
    workspaceId: string,
): Promise<WorkspaceModel[]> {
    const space = modelsSpace(root, workspaceId);
    const leaves = leavesOfTree(await readFolderTree(space));
    const listed = leaves.filter(({ leaf }) => leaf.kind === 'model');
    const read = await inGroups(listed, async ({ leaf, folder }) => {
        const document = await readDocument(treeFileAt(space, leaf.path), parseModelFile);

        if (!document.ok) {
            return [];
        }

        const said = modelSaidOf(document.value);

        return [{ name: leaf.name, ...said, ...(folder.length > 0 && { folder }) }];
    });

    return read.flat();
}
