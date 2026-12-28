import { Tree } from '@mandor/ui';
import { useRef, type PropsWithChildren } from 'react';
import { useStore } from 'zustand';

import type { FiledLine } from '../../filed-tree/filed-lines.js';
import type { FiledNode } from '../../filed-tree/filed-node.js';
import type { FiledView } from '../../filed-tree/filed-view.js';
import { useFiledKeys } from '../../filed-tree/useFiledKeys.js';
import { useFollowedFiledLine } from '../../filed-tree/useFollowedFiledLine.js';
import { useRevealedFiledLine } from '../../filed-tree/useRevealedFiledLine.js';
import { shellStore } from '../../shell-store.js';

type FiledTreeViewProps<N> = PropsWithChildren<{
    view: FiledView<N>;
    workspaceId: string;
    /** The lines on screen, the same ones the children draw a row each for. */
    lines: readonly FiledLine<N>[];
    label: string;
}>;

/**
 * A tree of folders and named leaves as the lateral draws it. The keys of its own are heard
 * around it, and it opens what hides the line of the tab in front.
 */
export function FiledTreeView<N extends FiledNode<N>>({
    view,
    workspaceId,
    lines,
    label,
    children,
}: FiledTreeViewProps<N>) {
    const { part, tree } = view;
    const around = useRef<HTMLDivElement>(null);
    const selected = useStore(tree.store, (state) => state.selected);
    const revealed = useRevealedFiledLine(view, workspaceId);
    const followed = useFollowedFiledLine(view, workspaceId);

    useFiledKeys(view, workspaceId, around);

    return (
        <div className="flex flex-col" data-part="filed-tree-view" data-tree={part} ref={around}>
            <Tree
                chevrons
                followed={followed}
                label={label}
                lines={lines}
                onActivate={(id, activation) => {
                    const line = lines.find((each) => each.id === id);

                    if (line !== undefined) {
                        view.activate(workspaceId, line, activation);
                    }
                }}
                onDelete={(paths) => {
                    tree.store.getState().setDeleting(paths);
                }}
                onExpandedChange={(path, expanded) => {
                    tree.store.getState().fold(workspaceId, path, !expanded);
                }}
                onRevealed={() => {
                    shellStore.getState().setRevealing(null);
                }}
                onSelectedChange={(paths) => {
                    tree.store.getState().setSelected(paths);
                }}
                revealed={revealed}
                selected={selected}
            >
                {children}
            </Tree>
        </div>
    );
}
