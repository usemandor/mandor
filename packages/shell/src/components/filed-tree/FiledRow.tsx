import { TreeRow } from '@mandor/ui';
import { useState, type PropsWithChildren } from 'react';
import { useStore } from 'zustand';

import type { FiledLine } from '../../filed-tree/filed-lines.js';
import type { FiledNode } from '../../filed-tree/filed-node.js';
import type { FiledView } from '../../filed-tree/filed-view.js';
import { useDrawnFiled } from '../../filed-tree/useDrawnFiled.js';
import { useFiledDrag } from '../../filed-tree/useFiledDrag.js';
import { treeItemMode } from '../../tree/tree-item-mode.js';

type FiledRowProps<N> = PropsWithChildren<{
    view: FiledView<N>;
    workspaceId: string;
    line: FiledLine<N>;
}>;

/**
 * One line of a tree: what its feature writes inside, on a row that is taken and dropped on.
 * While its name is being typed it cannot be dragged.
 */
export function FiledRow<N extends FiledNode<N>>({
    view,
    workspaceId,
    line,
    children,
}: FiledRowProps<N>) {
    const { expanded, level, node } = line;
    const renaming = useStore(view.tree.store, (state) => state.renaming === node.path);
    const nodes = useDrawnFiled(view.tree);
    const [element, setElement] = useState<HTMLDivElement | null>(null);
    const mode = treeItemMode(nodes, node, expanded === false);
    const drop = useFiledDrag(view.tree, renaming ? null : element, {
        level,
        mode,
        node,
        workspaceId,
    });

    return (
        <div
            data-drop={drop ?? undefined}
            data-level={String(level)}
            data-part="filed-row"
            data-path={node.path}
            data-tree={view.part}
            ref={setElement}
            role="presentation"
        >
            <TreeRow>{children}</TreeRow>
        </div>
    );
}
