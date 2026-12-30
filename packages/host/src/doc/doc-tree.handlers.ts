import {
    CHANNELS,
    docFolderCreateRequestSchema,
    docFolderDeleteRequestSchema,
    docFolderRenameRequestSchema,
    docMoveRequestSchema,
} from '@mandor/ipc';
import { isDocName } from '@mandor/schema';
import { createDocFolder, deleteDocFolder, moveDocNode, renameDocFolder } from '@mandor/store-fs';

import { nameOnDisk } from '../repo/name-on-disk.js';
import { treeHandlers } from '../tree/tree-handlers.js';
import { holderName, levelPlace, linePlace } from './doc-places.js';

const handlers = treeHandlers({
    requests: {
        createFolder: docFolderCreateRequestSchema,
        renameFolder: docFolderRenameRequestSchema,
        deleteFolder: docFolderDeleteRequestSchema,
        move: docMoveRequestSchema,
    },
    places: { levelPlace, linePlace, holderName },
    createFolder: createDocFolder,
    renameFolder: renameDocFolder,
    deleteFolder: deleteDocFolder,
    moveNode: moveDocNode,
    movedLeaf: async (root, workspaceId, { key, parent }) => {
        if (!isDocName(key)) {
            return undefined;
        }

        // A doc goes by its title, which its file says.
        const name = await nameOnDisk(root, linePlace(root, workspaceId, parent, key));

        return { kind: 'move-doc', name };
    },
});

/** The channels that change the folders of the docs and the place of what is in them. */
export const DOC_TREE_HANDLERS = [
    [CHANNELS.docCreateFolder, handlers.createFolder],
    [CHANNELS.docRenameFolder, handlers.renameFolder],
    [CHANNELS.docDeleteFolder, handlers.deleteFolder],
    [CHANNELS.docMove, handlers.move],
] as const;
