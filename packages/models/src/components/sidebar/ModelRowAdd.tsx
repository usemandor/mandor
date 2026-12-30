import { useMessages } from '@mandor/i18n';
import { ModelIcon } from '@mandor/icons';
import type { ModelNode } from '@mandor/schema';
import { AddFolderItem, AddMenu, fireAndForget, makeFiledFolder } from '@mandor/shell';
import { MenuItem, useRowTabIndex } from '@mandor/ui';
import { use } from 'react';

import { ComponentsContext } from '../../lib/components-context.js';
import { createModel } from '../../lib/create-model.js';
import { modelTree } from '../../lib/model-tree.js';
import { ComponentAddItems } from './ComponentAddItems.js';

type ModelRowAddProps = { node: ModelNode; workspaceId: string };

/** The add of a folder; a model or a response holds nothing, so its line has none. */
export function ModelRowAdd({ node, workspaceId }: ModelRowAddProps) {
    const tabIndex = useRowTabIndex();

    if (node.kind !== 'folder') {
        return null;
    }

    return (
        <AddMenu tabIndex={tabIndex}>
            <FolderAddItems folder={node.path} workspaceId={workspaceId} />
        </AddMenu>
    );
}

/** What a folder can be given: components where both kinds are listed, models where not. */
function FolderAddItems({ folder, workspaceId }: { folder: string; workspaceId: string }) {
    if (use(ComponentsContext) === null) {
        return <ModelAddItems folder={folder} workspaceId={workspaceId} />;
    }

    return <ComponentAddItems folder={folder} workspaceId={workspaceId} />;
}

/** What a folder of models alone can be given. */
function ModelAddItems({ folder, workspaceId }: { folder: string; workspaceId: string }) {
    const messages = useMessages('models');

    return (
        <>
            <MenuItem
                onSelect={() => {
                    fireAndForget(createModel(workspaceId, messages('modelName'), { folder }));
                }}
            >
                <ModelIcon />
                {messages('modelName')}
            </MenuItem>
            <AddFolderItem
                onSelect={() => {
                    const name = messages('newFolder');

                    fireAndForget(makeFiledFolder(modelTree, workspaceId, name, folder));
                }}
            />
        </>
    );
}
