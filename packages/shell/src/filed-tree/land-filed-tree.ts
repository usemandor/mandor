import { shellStore } from '../shell-store.js';
import { standingFolders } from '../sidebar/open-folders.js';
import { filedFolderPaths } from './filed-folder-paths.js';
import type { FiledNode } from './filed-node.js';
import type { FiledConfig } from './filed-tree-shape.js';

/**
 * Lands the tree of a workspace as disk answered it, and forgets the folders left open in it that
 * it no longer holds. With a change still on its way, what disk says is behind what the person
 * did, so nothing is forgotten until a later read.
 */
export function landFiledTree<N extends FiledNode<N>>(
    { area, store }: Pick<FiledConfig<N>, 'area' | 'store'>,
    workspaceId: string,
    nodes: N[],
): void {
    store.getState().setTree(nodes);

    if (store.getState().pending.length === 0) {
        shellStore
            .getState()
            .changeOpenFolders(workspaceId, area, (open) =>
                standingFolders(open, filedFolderPaths(nodes)),
            );
    }
}
