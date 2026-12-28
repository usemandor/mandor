import { useMessages } from '@mandor/i18n';
import { DuplicateIcon, FolderIcon, ModelIcon } from '@mandor/icons';
import type { ModelNode } from '@mandor/schema';
import {
    ConflictMenuItem,
    FiledRowMenu,
    fireAndForget,
    makeFiledFolder,
    isCopy,
} from '@mandor/shell';
import { MenuItem, MenuSeparator } from '@mandor/ui';

import { createModel } from '../../lib/create-model.js';
import { duplicateModel } from '../../lib/duplicate-model.js';
import { modelEntity } from '../../lib/model-entity.js';
import { modelTreeView } from '../../lib/model-tree-view.js';
import { modelTree } from '../../lib/model-tree.js';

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
            <CreateItems node={node} workspaceId={workspaceId} />
            <DuplicateItem node={node} workspaceId={workspaceId} />
        </FiledRowMenu>
    );
}

function CreateItems({ node, workspaceId }: ModelRowMenuProps) {
    const messages = useMessages('models');

    if (node.kind !== 'folder') {
        return null;
    }

    return (
        <>
            <MenuItem
                onSelect={() => {
                    const name = messages('newFolder');

                    fireAndForget(makeFiledFolder(modelTree, workspaceId, name, node.path));
                }}
            >
                <FolderIcon />
                {messages('newFolder')}
            </MenuItem>
            <MenuItem
                onSelect={() => {
                    const base = messages('modelName');

                    fireAndForget(createModel(workspaceId, base, { folder: node.path }));
                }}
            >
                <ModelIcon />
                {messages('newModel')}
            </MenuItem>
            <MenuSeparator />
        </>
    );
}

function DuplicateItem({ node, workspaceId }: ModelRowMenuProps) {
    const messages = useMessages('models');

    if (node.kind !== 'model' || isCopy(node)) {
        return null;
    }

    return (
        <MenuItem
            onSelect={() => {
                fireAndForget(duplicateModel(workspaceId, node));
            }}
        >
            <DuplicateIcon />
            {messages('duplicate')}
        </MenuItem>
    );
}

function ModelClashItem({ node, workspaceId }: ModelRowMenuProps) {
    if (node.kind !== 'model') {
        return null;
    }

    return <ConflictMenuItem entity={modelEntity(workspaceId, node.name)} />;
}
