import { useMessages } from '@mandor/i18n';
import { ModelIcon } from '@mandor/icons';
import type { ModelNode } from '@mandor/schema';
import { AddFolderItem, AddMenu, fireAndForget, makeFiledFolder } from '@mandor/shell';
import { MenuItem, useRowTabIndex } from '@mandor/ui';

import { createModel } from '../../lib/create-model.js';
import { modelTree } from '../../lib/model-tree.js';

type ModelRowAddProps = { node: ModelNode; workspaceId: string };

/** The add of a folder of models; a model holds nothing, so its line has none. */
export function ModelRowAdd({ node, workspaceId }: ModelRowAddProps) {
    const messages = useMessages('models');
    const tabIndex = useRowTabIndex();

    if (node.kind !== 'folder') {
        return null;
    }

    return (
        <AddMenu tabIndex={tabIndex}>
            <MenuItem
                onSelect={() => {
                    const base = messages('modelName');

                    fireAndForget(createModel(workspaceId, base, { folder: node.path }));
                }}
            >
                <ModelIcon />
                {messages('modelName')}
            </MenuItem>
            <AddFolderItem
                onSelect={() => {
                    const name = messages('newFolder');

                    fireAndForget(makeFiledFolder(modelTree, workspaceId, name, node.path));
                }}
            />
        </AddMenu>
    );
}
