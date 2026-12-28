import type { RepoChange } from '@mandor/git';
import {
    CHANNELS,
    docFolderCreateRequestSchema,
    docFolderDeleteRequestSchema,
    docFolderRenameRequestSchema,
    docMoveRequestSchema,
    type DocMoveRequest,
    type Empty,
} from '@mandor/ipc';
import { docPlace, isDocName } from '@mandor/schema';
import { createDocFolder, deleteDocFolder, moveDocNode, renameDocFolder } from '@mandor/store-fs';

import { rootedHandler } from '../ipc/rooted-handler.js';
import { nameOnDisk } from '../repo/name-on-disk.js';
import { reshapeRepo } from '../repo/reshape-repo.js';
import { holderName, levelPlace, linePlace } from './doc-places.js';

/** Nothing comes back from a change of the tree: the answer is that it happened. */
const NOTHING: Empty = {};

const createFolder = rootedHandler(docFolderCreateRequestSchema, (root, request) => {
    const { workspaceId, parent, id, name } = request;
    const paths = [linePlace(root, workspaceId, parent, id), levelPlace(root, workspaceId, parent)];

    return reshapeRepo({ root, paths, change: { kind: 'create-folder', name } }, async () => {
        await createDocFolder(root, workspaceId, parent, { id, name });

        return NOTHING;
    });
});

const renameFolder = rootedHandler(docFolderRenameRequestSchema, (root, request) => {
    const { workspaceId, folder, name } = request;
    const paths = [levelPlace(root, workspaceId, folder)];

    return reshapeRepo({ root, paths, change: { kind: 'rename-folder', name } }, async () => {
        await renameDocFolder(root, workspaceId, folder, name);

        return NOTHING;
    });
});

const removeFolder = rootedHandler(docFolderDeleteRequestSchema, (root, request) => {
    const { workspaceId, folder } = request;
    const { key, parent } = docPlace(folder);
    const paths = [
        linePlace(root, workspaceId, parent, key),
        levelPlace(root, workspaceId, parent),
    ];
    const change = async (): Promise<RepoChange> => ({
        kind: 'delete-folder',
        name: await holderName(root, workspaceId, folder),
    });

    return reshapeRepo({ root, paths, change }, async () => {
        await deleteDocFolder(root, workspaceId, folder);

        return NOTHING;
    });
});

/** How a move reads in the history: a change of order alone is one of the folder that holds it. */
async function moveChange(root: string, request: DocMoveRequest): Promise<RepoChange> {
    const { workspaceId, from, parent } = request;
    const source = docPlace(from);

    if (source.parent === parent) {
        return { kind: 'reorder-folder', name: await holderName(root, workspaceId, parent) };
    }

    const to = await holderName(root, workspaceId, parent);

    if (!isDocName(source.key)) {
        return { kind: 'move-folder', name: await holderName(root, workspaceId, from), to };
    }

    const name = await nameOnDisk(root, linePlace(root, workspaceId, source.parent, source.key));

    return { kind: 'move-doc', name, to };
}

const move = rootedHandler(docMoveRequestSchema, (root, request) => {
    const { workspaceId, from, parent, before } = request;
    const source = docPlace(from);
    const paths = [
        linePlace(root, workspaceId, source.parent, source.key),
        linePlace(root, workspaceId, parent, source.key),
        levelPlace(root, workspaceId, source.parent),
        levelPlace(root, workspaceId, parent),
    ];
    const change = (): Promise<RepoChange> => moveChange(root, request);

    return reshapeRepo({ root, paths: [...new Set(paths)], change }, async () => {
        await moveDocNode(root, workspaceId, { from, parent, before });

        return NOTHING;
    });
});

/** The channels that change the folders of the docs and the place of what is in them. */
export const DOC_TREE_HANDLERS = [
    [CHANNELS.docCreateFolder, createFolder],
    [CHANNELS.docRenameFolder, renameFolder],
    [CHANNELS.docDeleteFolder, removeFolder],
    [CHANNELS.docMove, move],
] as const;
