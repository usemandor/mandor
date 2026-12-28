import { useMessages } from '@mandor/i18n';
import { InlineNameInput, RowLabel } from '@mandor/ui';
import { useStore } from 'zustand';

import type { FiledNode } from '../../filed-tree/filed-node.js';
import type { FiledView } from '../../filed-tree/filed-view.js';
import { fireAndForget } from '../../fire-and-forget.js';

type FiledRowNameProps<N> = {
    view: FiledView<N>;
    workspaceId: string;
    node: N;
    /** What the field that renames the line is called. */
    label: string;
    /** Why a name cannot be taken, when the feature knows before asking disk. */
    refusal?: ((draft: string) => string | undefined) | undefined;
};

/** The name of a line, or the field that renames it, in the same place. */
export function FiledRowName<N extends FiledNode<N>>({
    view,
    workspaceId,
    node,
    label,
    refusal,
}: FiledRowNameProps<N>) {
    const renaming = useStore(view.tree.store, (state) => state.renaming === node.path);
    const shellWords = useMessages('shell');

    function commit(value: string): boolean {
        const name = value.trim();

        if (name.length === 0) {
            return false;
        }

        view.tree.store.getState().setRenaming(null);
        fireAndForget(view.rename(workspaceId, node, name));

        return true;
    }

    if (renaming) {
        return (
            <InlineNameInput
                label={label}
                onCancel={() => {
                    view.tree.store.getState().setRenaming(null);
                }}
                onCommit={commit}
                onEscape={() => {
                    fireAndForget(view.cancelNaming(workspaceId, node));
                }}
                refusal={refusal}
                value={node.title}
            />
        );
    }

    // A line nothing could be read from still has a row: it says it has no name.
    return <RowLabel>{node.title === '' ? shellWords('untitled') : node.title}</RowLabel>;
}
