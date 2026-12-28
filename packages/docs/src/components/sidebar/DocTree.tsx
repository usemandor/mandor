import { useMessages } from '@mandor/i18n';
import { FiledTreeView, useFiledLines } from '@mandor/shell';

import { docTreeView } from '../../lib/doc-tree-view.js';
import { docTree } from '../../lib/doc-tree.js';
import { DocDeleteDialog } from './DocDeleteDialog.js';
import { DocRow } from './DocRow.js';

type DocTreeProps = { workspaceId: string };

/**
 * The docs of a workspace as a tree. The question before deleting stands beside it, never inside
 * a line that scrolls away.
 */
export function DocTree({ workspaceId }: DocTreeProps) {
    const messages = useMessages('docs');
    const lines = useFiledLines(docTree, workspaceId);

    return (
        <>
            <FiledTreeView
                label={messages('heading')}
                lines={lines}
                view={docTreeView}
                workspaceId={workspaceId}
            >
                {lines.map((line) => (
                    <DocRow key={line.id} line={line} workspaceId={workspaceId} />
                ))}
            </FiledTreeView>
            <DocDeleteDialog workspaceId={workspaceId} />
        </>
    );
}
