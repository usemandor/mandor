import { useMessages } from '@mandor/i18n';
import { DuplicateIcon } from '@mandor/icons';
import type { ModelNode } from '@mandor/schema';
import { ConflictMenuItem, FiledRowMenu, fireAndForget, isCopy } from '@mandor/shell';
import { MenuItem } from '@mandor/ui';

import { LEAF_KINDS } from '../../lib/leaf-kinds.js';
import { componentEntity } from '../../lib/model-entity.js';
import { modelTreeView } from '../../lib/model-tree-view.js';

type ModelRowMenuProps = { node: ModelNode; workspaceId: string };

/** What a row of models offers, then what every row of a tree offers. */
export function ModelRowMenu({ node, workspaceId }: ModelRowMenuProps) {
    const messages = useMessages('models');
    const words = {
        options: messages('rowOptions'),
        rename: messages('rename'),
        remove: messages('delete'),
    };

    return (
        <FiledRowMenu node={node} view={modelTreeView} words={words} workspaceId={workspaceId}>
            <ModelClashItem node={node} workspaceId={workspaceId} />
            <DuplicateItem node={node} workspaceId={workspaceId} />
        </FiledRowMenu>
    );
}

function DuplicateItem({ node, workspaceId }: ModelRowMenuProps) {
    const messages = useMessages('models');

    if (node.kind === 'folder' || isCopy(node)) {
        return null;
    }

    return (
        <MenuItem
            onSelect={() => {
                fireAndForget(LEAF_KINDS[node.kind].duplicate(workspaceId, node));
            }}
        >
            <DuplicateIcon />
            {messages('duplicate')}
        </MenuItem>
    );
}

function ModelClashItem({ node, workspaceId }: ModelRowMenuProps) {
    if (node.kind === 'folder') {
        return null;
    }

    return <ConflictMenuItem entity={componentEntity(node.kind, workspaceId, node.name)} />;
}
