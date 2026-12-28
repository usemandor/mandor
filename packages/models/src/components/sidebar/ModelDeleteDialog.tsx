import { useMessages } from '@mandor/i18n';
import { FiledDeleteDialog, useDoomed } from '@mandor/shell';

import { useDoomedUses } from '../../hooks/useDoomedUses.js';
import { deleteModelLines, modelThing } from '../../lib/delete-model.js';
import { deleteModelQuestion } from '../../lib/delete-model-question.js';
import { modelTree } from '../../lib/model-tree.js';

type ModelDeleteDialogProps = { workspaceId: string };

/** The one question before models or folders leave the workspace; it says who uses them. */
export function ModelDeleteDialog({ workspaceId }: ModelDeleteDialogProps) {
    const messages = useMessages('models');
    const doomed = useDoomed(modelTree);
    const used = useDoomedUses(workspaceId, doomed);
    const { title, body } = deleteModelQuestion(doomed, used, messages);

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
                remove: (lines) => deleteModelLines(workspaceId, lines),
                thing: (node) => modelThing(workspaceId, node),
            }}
            tree={modelTree}
        />
    );
}
