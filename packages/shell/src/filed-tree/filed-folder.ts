import { childPath, freeName, newId } from '@mandor/schema';

import { siblingsIn } from '../tree/tree-paths.js';
import type { FiledNode } from './filed-node.js';
import type { FiledTree } from './filed-tree-shape.js';

/**
 * Makes an empty folder at once, numbered past the folders beside it, and leaves its row naming
 * it. The window draws the id it is filed under, so the row is the real one from the start.
 */
export async function makeFiledFolder<N extends FiledNode<N>>(
    tree: FiledTree<N>,
    workspaceId: string,
    name: string,
    parent = '',
): Promise<void> {
    const id = newId();
    const path = childPath(parent, id);
    const beside = siblingsIn(tree.store.getState().nodes, parent);
    const born = freeName(
        name,
        beside.filter((node) => node.children !== undefined).map((node) => node.title),
    );
    const made = tree.write(workspaceId, [
        {
            change: { kind: 'add', parent, node: tree.folder(path, born) },
            write: () => tree.disk().createFolder({ workspaceId, parent, id, name: born }),
        },
    ]);

    tree.showLine(workspaceId, path);
    tree.fold(workspaceId, path, false);
    tree.store.getState().nameJustMade(path);

    if (!(await made) && tree.store.getState().renaming === path) {
        tree.store.getState().setRenaming(null);
    }
}
