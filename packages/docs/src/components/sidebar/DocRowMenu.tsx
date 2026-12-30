import { useMessages } from '@mandor/i18n';
import type { DocNode } from '@mandor/schema';
import { ConflictMenuItem, FiledRowMenu } from '@mandor/shell';

import { docEntity } from '../../lib/doc-entity.js';
import { docTreeView } from '../../lib/doc-tree-view.js';

type DocRowMenuProps = { node: DocNode; workspaceId: string };

/** What a row of the tree offers: what every row of a tree offers, and the way to a clash. */
export function DocRowMenu({ node, workspaceId }: DocRowMenuProps) {
    const messages = useMessages('docs');
    const words = {
        options: messages('rowOptions'),
        rename: messages('rename'),
        remove: messages('delete'),
    };

    return (
        <FiledRowMenu node={node} view={docTreeView} words={words} workspaceId={workspaceId}>
            <DocClashItem node={node} workspaceId={workspaceId} />
        </FiledRowMenu>
    );
}

function DocClashItem({ node, workspaceId }: DocRowMenuProps) {
    if (node.kind !== 'doc') {
        return null;
    }

    return <ConflictMenuItem entity={docEntity(workspaceId, node.name)} />;
}
