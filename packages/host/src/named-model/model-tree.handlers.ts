import {
    CHANNELS,
    modelFolderCreateRequestSchema,
    modelFolderDeleteRequestSchema,
    modelFolderRenameRequestSchema,
    modelMoveRequestSchema,
} from '@mandor/ipc';
import { modelNameOfFile } from '@mandor/schema';
import {
    createModelFolder,
    deleteModelFolder,
    moveModelNode,
    renameModelFolder,
} from '@mandor/store-fs';

import { treeHandlers } from '../tree/tree-handlers.js';
import { modelFailure } from './model-failure.js';
import { holderName, levelPlace, linePlace } from './model-places.js';

const handlers = treeHandlers({
    requests: {
        createFolder: modelFolderCreateRequestSchema,
        renameFolder: modelFolderRenameRequestSchema,
        deleteFolder: modelFolderDeleteRequestSchema,
        move: modelMoveRequestSchema,
    },
    places: { levelPlace, linePlace, holderName },
    createFolder: createModelFolder,
    renameFolder: renameModelFolder,
    deleteFolder: deleteModelFolder,
    moveNode: moveModelNode,
    movedLeaf: (_root, _workspaceId, { key }) => {
        // A model goes by the name of its file.
        const name = modelNameOfFile(key);

        return Promise.resolve(
            name === undefined ? undefined : { kind: 'move-model' as const, name },
        );
    },
    onError: modelFailure,
});

/** The channels that change the folders of the models and the place of what is in them. */
export const MODEL_TREE_HANDLERS = [
    [CHANNELS.modelCreateFolder, handlers.createFolder],
    [CHANNELS.modelRenameFolder, handlers.renameFolder],
    [CHANNELS.modelDeleteFolder, handlers.deleteFolder],
    [CHANNELS.modelMove, handlers.move],
] as const;
