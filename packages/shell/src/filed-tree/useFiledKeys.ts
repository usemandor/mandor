import type { RefObject } from 'react';

import { treeNodeAt, type PathNode } from '../tree/tree-paths.js';
import { useTreeMoveKeys } from '../tree/useTreeMoveKeys.js';
import { useTreeRenameKey } from '../tree/useTreeRenameKey.js';
import type { FiledView } from './filed-view.js';

/** The keys of a tree of its own: F2 renames the focused line, Alt and the arrows move it. */
export function useFiledKeys<N extends PathNode<N>>(
    view: FiledView<N>,
    workspaceId: string,
    element: RefObject<HTMLElement | null>,
): void {
    const { renamable, tree } = view;

    useTreeRenameKey(element, (path) => {
        const { nodes, setRenaming } = tree.store.getState();
        const node = treeNodeAt(nodes, path);

        if (node !== null && renamable(node)) {
            setRenaming(path);
        }
    });
    useTreeMoveKeys(element, {
        nodes: tree.drawn,
        place: (node, spot) => {
            tree.placeDrawn(workspaceId, [node], spot);
        },
    });
}
