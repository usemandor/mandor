import { useMessages } from '@mandor/i18n';
import { FiledDeleteDialog, useDoomed } from '@mandor/shell';

import { deleteDocQuestion } from '../../lib/delete-doc-question.js';
import { deleteDocLines } from '../../lib/delete-doc.js';
import { docThing } from '../../lib/doc-thing.js';
import { docTree } from '../../lib/doc-tree.js';

type DocDeleteDialogProps = { workspaceId: string };

/** The one question before docs or folders leave the workspace. */
export function DocDeleteDialog({ workspaceId }: DocDeleteDialogProps) {
    const messages = useMessages('docs');
    const doomed = useDoomed(docTree);
    const { title, body } = deleteDocQuestion(doomed, messages);

    return (
        <FiledDeleteDialog
            doomed={doomed}
            question={{
                title,
                body,
                cancel: messages('deleteCancel'),
                confirm: messages('deleteConfirm'),
            }}
            removal={{
                remove: (lines) => deleteDocLines(workspaceId, lines),
                thing: (node) => docThing(workspaceId, node),
            }}
            tree={docTree}
        />
    );
}
