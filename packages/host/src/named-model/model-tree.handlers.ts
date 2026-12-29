import {
    CHANNELS,
    modelFolderCreateRequestSchema,
    modelFolderDeleteRequestSchema,
    modelFolderRenameRequestSchema,
    modelMoveRequestSchema,
} from '@mandor/ipc';
import { modelNameOfFile, responseNameOfFile } from '@mandor/schema';
import {
    createModelFolder,
    deleteModelFolder,
    moveModelNode,
    renameModelFolder,
} from '@mandor/store-fs';

import { treeHandlers } from '../tree/tree-handlers.js';
import { modelFailure } from './model-failure.js';
import { holderName, levelPlace, linePlace } from './model-places.js';

/** A model or a shared response goes by the name of its file; a folder is neither. */
function movedLeafOf(key: string) {
    const model = modelNameOfFile(key);
    const response = responseNameOfFile(key);

    if (model !== undefined) {
        return { kind: 'move-model' as const, name: model };
    }

    return response === undefined ? undefined : { kind: 'move-response' as const, name: response };
}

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
    movedLeaf: (_root, _workspaceId, { key }) => Promise.resolve(movedLeafOf(key)),
    onError: modelFailure,
});

/** The channels that change the folders of the models and the place of what is in them. */
export const MODEL_TREE_HANDLERS = [
    [CHANNELS.modelCreateFolder, handlers.createFolder],
    [CHANNELS.modelRenameFolder, handlers.renameFolder],
    [CHANNELS.modelDeleteFolder, handlers.deleteFolder],
    [CHANNELS.modelMove, handlers.move],
] as const;
