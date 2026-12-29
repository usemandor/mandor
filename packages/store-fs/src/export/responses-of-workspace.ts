import { parseResponseFile } from '@mandor/schema';
import type { WorkspaceResponse } from '@mandor/interop-core';

import { inGroups } from '../disk/in-groups.js';
import { readDocument } from '../disk/read-document.js';
import { modelsSpace } from '../named-model/models-space.js';
import { readFolderTree } from '../tree/read-tree.js';
import { leavesOfTree } from '../tree/tree-leaves.js';
import { treeFileAt } from '../tree/tree-path.js';

/**
 * Every shared response in the order the tree reads, with what its file holds and the folders it
 * is in. A file nobody can read says nothing to carry, so it stays.
 */
export async function responsesOfWorkspace(
    root: string,
    workspaceId: string,
): Promise<WorkspaceResponse[]> {
    const space = modelsSpace(root, workspaceId);
    const leaves = leavesOfTree(await readFolderTree(space));
    const listed = leaves.filter(({ leaf }) => leaf.kind === 'response' && !leaf.duplicate);
    const read = await inGroups(listed, async ({ leaf, folder }) => {
        const document = await readDocument(treeFileAt(space, leaf.path), parseResponseFile);

        return document.ok
            ? [{ name: leaf.name, ...document.value, ...(folder.length > 0 && { folder }) }]
            : [];
    });

    return read.flat();
}
