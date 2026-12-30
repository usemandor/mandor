import { newId } from '@mandor/schema';

import { makeTreeFolder } from '../tree/tree-folder.js';
import type { TreeFolderNode, TreeLeaf, TreeNode, TreeSpace } from '../tree/tree-space.js';

/**
 * Goes down the folders named, outermost first, taking the one of each title and making the ones
 * that lack, which `nodes` then holds. Answers its path; the top for no title. The order of the
 * level is left for when all the import adds is there.
 */
export async function ensureTreeFolders<Leaf extends TreeLeaf>(
    space: TreeSpace<Leaf>,
    nodes: TreeNode<Leaf>[],
    titles: readonly string[],
): Promise<string> {
    let level = nodes;
    let path = '';

    for (const title of titles) {
        let folder = level.find(
            (node): node is TreeFolderNode<Leaf> => 'children' in node && node.title === title,
        );

        if (folder === undefined) {
            const made = await makeTreeFolder(space, path, { id: newId(), name: title });

            folder = { kind: 'folder', path: made, title, children: [] };
            level.push(folder);
        }

        path = folder.path;
        level = folder.children;
    }

    return path;
}
