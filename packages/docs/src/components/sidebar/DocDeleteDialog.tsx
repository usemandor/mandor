import { useMessages } from '@mandor/i18n';
import { fireAndForget, topmostNodes, useDeletedTitle, useUndoToast } from '@mandor/shell';
import { ConfirmDialog } from '@mandor/ui';
import { useStore } from 'zustand';

import { docsStore } from '../../docs-store.js';
import { deleteDocQuestion } from '../../lib/delete-doc-question.js';
import { deleteDocLines } from '../../lib/delete-doc.js';
import { docThing } from '../../lib/doc-thing.js';

type DocDeleteDialogProps = { workspaceId: string };

/**
 * The one question before docs or folders leave the workspace, from the menu of a row or with the
 * Delete key. It stands beside the tree and not in a row, because the row that asked may scroll
 * out of the window.
 */
export function DocDeleteDialog({ workspaceId }: DocDeleteDialogProps) {
    const messages = useMessages('docs');
    const deleting = useStore(docsStore, (state) => state.deleting);
    const nodes = useStore(docsStore, (state) => state.nodes);
    const doomed = topmostNodes(nodes, deleting ?? []);
    const { title, body } = deleteDocQuestion(doomed, messages);
    const deletedTitle = useDeletedTitle();
    const tellDeleted = useUndoToast();

    function close(): void {
        docsStore.getState().setDeleting(null);
    }

    return (
        // modal-policy: irreversible-confirmation
        <ConfirmDialog
            cancelLabel={messages('deleteCancel')}
            confirmLabel={messages('deleteConfirm')}
            description={body}
            onCancel={close}
            onConfirm={() => {
                close();
                fireAndForget(
                    deleteDocLines(workspaceId, doomed).then((removed) => {
                        if (removed) {
                            tellDeleted({
                                title: deletedTitle(doomed.map((node) => node.title)),
                                things: doomed.map((node) => docThing(workspaceId, node)),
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
            title={title}
        />
    );
}
