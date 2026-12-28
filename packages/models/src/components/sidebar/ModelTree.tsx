import { useMessages } from '@mandor/i18n';
import { FiledTreeView, useFiledLines } from '@mandor/shell';

import { modelTreeView } from '../../lib/model-tree-view.js';
import { modelTree } from '../../lib/model-tree.js';
import { ModelDeleteDialog } from './ModelDeleteDialog.js';
import { ModelRow } from './ModelRow.js';

type ModelTreeProps = { workspaceId: string };

/** The models of a workspace as a tree, with the question before deleting beside it. */
export function ModelTree({ workspaceId }: ModelTreeProps) {
    const messages = useMessages('models');
    const lines = useFiledLines(modelTree, workspaceId);

    return (
        <>
            <FiledTreeView
                label={messages('heading')}
                lines={lines}
                view={modelTreeView}
                workspaceId={workspaceId}
            >
                {lines.map((line) => (
                    <ModelRow key={line.id} line={line} workspaceId={workspaceId} />
                ))}
            </FiledTreeView>
            <ModelDeleteDialog workspaceId={workspaceId} />
        </>
    );
}
