import { useMessages } from '@mandor/i18n';
import { ModelIcon, ResponseIcon } from '@mandor/icons';
import { AddFolderItem, fireAndForget, makeFiledFolder } from '@mandor/shell';
import { MenuItem, MenuSeparator } from '@mandor/ui';

import { createModel } from '../../lib/create-model.js';
import { createResponse } from '../../lib/create-response.js';
import { modelTree } from '../../lib/model-tree.js';

type ComponentAddItemsProps = {
    workspaceId: string;
    /** The folder to make it in; empty is the top. */
    folder: string;
    onMake?: (() => void) | undefined;
};

/** What a place of the components can be given: a model, a shared response or a folder. */
export function ComponentAddItems({ workspaceId, folder, onMake }: ComponentAddItemsProps) {
    const messages = useMessages('models');

    return (
        <>
            <MenuItem
                onSelect={() => {
                    onMake?.();
                    fireAndForget(createModel(workspaceId, messages('modelName'), { folder }));
                }}
            >
                <ModelIcon />
                {messages('modelName')}
            </MenuItem>
            <MenuItem
                onSelect={() => {
                    onMake?.();
                    fireAndForget(
                        createResponse(workspaceId, messages('responseName'), { folder }),
                    );
                }}
            >
                <ResponseIcon />
                {messages('responseName')}
            </MenuItem>
            <MenuSeparator />
            <AddFolderItem
                onSelect={() => {
                    const name = messages('newFolder');

                    onMake?.();
                    fireAndForget(makeFiledFolder(modelTree, workspaceId, name, folder));
                }}
            />
        </>
    );
}
