import type { DeletedThing } from '@mandor/ipc';
import { ConfirmDialog } from '@mandor/ui';

import type { FiledNode } from '../../filed-tree/filed-node.js';
import type { FiledTree } from '../../filed-tree/filed-tree-shape.js';
import { fireAndForget } from '../../fire-and-forget.js';
import { useDeletedTitle } from '../../hooks/useDeletedTitle.js';
import { useUndoToast } from '../../hooks/useUndoToast.js';

/** What the question says, in the words of the feature. */
type FiledQuestion = { title: string; body: string; cancel: string; confirm: string };

/** How the deletion is done and undone. */
type FiledRemoval<N> = {
    remove: (lines: readonly N[]) => Promise<boolean>;
    /** How a line is asked for back. */
    thing: (node: N) => DeletedThing;
};

type FiledDeleteDialogProps<N> = {
    tree: FiledTree<N>;
    doomed: readonly N[];
    question: FiledQuestion;
    removal: FiledRemoval<N>;
};

/**
 * The one question before lines leave the workspace, from the menu of a row or with the Delete
 * key. It stands beside the tree and not in a row, because the row that asked may scroll out of
 * the window.
 */
export function FiledDeleteDialog<N extends FiledNode<N>>({
    tree,
    doomed,
    question,
    removal,
}: FiledDeleteDialogProps<N>) {
    const deletedTitle = useDeletedTitle();
    const tellDeleted = useUndoToast();

    function close(): void {
        tree.store.getState().setDeleting(null);
    }

    return (
        // modal-policy: irreversible-confirmation
        <ConfirmDialog
            cancelLabel={question.cancel}
            confirmLabel={question.confirm}
            description={question.body}
            onCancel={close}
            onConfirm={() => {
                close();
                fireAndForget(
                    removal.remove(doomed).then((removed) => {
                        if (removed) {
                            tellDeleted({
                                title: deletedTitle(doomed.map((node) => node.title)),
                                things: doomed.map(removal.thing),
                            });
                        }
                    }),
                );
            }}
            onOpenChange={(open) => {
                if (!open) {
                    close();
                }
            }}
            open={doomed.length > 0}
            title={question.title}
        />
    );
}
