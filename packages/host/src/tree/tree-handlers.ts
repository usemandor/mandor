import type { RepoChange } from '@mandor/git';
import type { Empty, Err, Result } from '@mandor/ipc';
import { docPlace } from '@mandor/schema';
import type { z } from 'zod';

import { rootedHandler } from '../ipc/rooted-handler.js';
import { reshapeRepo } from '../repo/reshape-repo.js';
import type { TreePathspecs } from './tree-pathspecs.js';

type InWorkspace = { workspaceId: string };
type NewFolder = InWorkspace & { parent: string; id: string; name: string };
type NamedFolder = InWorkspace & { folder: string; name: string };
type GoneFolder = InWorkspace & { folder: string };
type Move = InWorkspace & { from: string; parent: string; before: string | null };

/** How the history reads a leaf that went to another folder. */
type MovedLeaf = { kind: 'move-doc' | 'move-model' | 'move-response'; name: string };

/** A tree of a workspace as its folders are changed: the requests, the writes and the names. */
export type WorkspaceTree = {
    requests: {
        createFolder: z.ZodType<NewFolder>;
        renameFolder: z.ZodType<NamedFolder>;
        deleteFolder: z.ZodType<GoneFolder>;
        move: z.ZodType<Move>;
    };
    places: TreePathspecs;
    createFolder: (
        root: string,
        workspaceId: string,
        parent: string,
        folder: { id: string; name: string },
    ) => Promise<unknown>;
    renameFolder: (
        root: string,
        workspaceId: string,
        folder: string,
        name: string,
    ) => Promise<unknown>;
    deleteFolder: (root: string, workspaceId: string, folder: string) => Promise<unknown>;
    moveNode: (
        root: string,
        workspaceId: string,
        move: Omit<Move, 'workspaceId'>,
    ) => Promise<unknown>;
    /** The leaf a key of a level names, as it moved from `parent`; nothing for a folder. */
    movedLeaf: (
        root: string,
        workspaceId: string,
        source: { key: string; parent: string },
    ) => Promise<MovedLeaf | undefined>;
    onError?: (error: unknown) => Err;
};

type TreeHandler = (raw: unknown) => Promise<Result<Empty>>;

/** Nothing comes back from a change of the tree: the answer is that it happened. */
const NOTHING: Empty = {};

/** How a move reads in the history: a change of order alone is one of the folder that holds it. */
async function moveChange(tree: WorkspaceTree, root: string, move: Move): Promise<RepoChange> {
    const { workspaceId, from, parent } = move;
    const { holderName } = tree.places;
    const source = docPlace(from);

    if (source.parent === parent) {
        return { kind: 'reorder-folder', name: await holderName(root, workspaceId, parent) };
    }

    const to = await holderName(root, workspaceId, parent);
    const leaf = await tree.movedLeaf(root, workspaceId, source);

    if (leaf === undefined) {
        return { kind: 'move-folder', name: await holderName(root, workspaceId, from), to };
    }

    return { ...leaf, to };
}

function moveHandler(tree: WorkspaceTree): TreeHandler {
    const { linePlace, levelPlace } = tree.places;

    return rootedHandler(
        tree.requests.move,
        (root, request) => {
            const { workspaceId, from, parent, before } = request;
            const source = docPlace(from);
            const paths = [
                linePlace(root, workspaceId, source.parent, source.key),
                linePlace(root, workspaceId, parent, source.key),
                levelPlace(root, workspaceId, source.parent),
                levelPlace(root, workspaceId, parent),
            ];
            const change = (): Promise<RepoChange> => moveChange(tree, root, request);

            return reshapeRepo({ root, paths: [...new Set(paths)], change }, async () => {
                await tree.moveNode(root, workspaceId, { from, parent, before });

                return NOTHING;
            });
        },
        tree.onError,
    );
}

function removeHandler(tree: WorkspaceTree): TreeHandler {
    const { linePlace, levelPlace, holderName } = tree.places;

    return rootedHandler(
        tree.requests.deleteFolder,
        (root, { workspaceId, folder }) => {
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
                await tree.deleteFolder(root, workspaceId, folder);

                return NOTHING;
            });
        },
        tree.onError,
    );
}

function createHandler(tree: WorkspaceTree): TreeHandler {
    const { linePlace, levelPlace } = tree.places;

    return rootedHandler(
        tree.requests.createFolder,
        (root, { workspaceId, parent, id, name }) => {
            const paths = [
                linePlace(root, workspaceId, parent, id),
                levelPlace(root, workspaceId, parent),
            ];
            const change: RepoChange = { kind: 'create-folder', name };

            return reshapeRepo({ root, paths, change }, async () => {
                await tree.createFolder(root, workspaceId, parent, { id, name });

                return NOTHING;
            });
        },
        tree.onError,
    );
}

function renameHandler(tree: WorkspaceTree): TreeHandler {
    return rootedHandler(
        tree.requests.renameFolder,
        (root, { workspaceId, folder, name }) => {
            const paths = [tree.places.levelPlace(root, workspaceId, folder)];
            const change: RepoChange = { kind: 'rename-folder', name };

            return reshapeRepo({ root, paths, change }, async () => {
                await tree.renameFolder(root, workspaceId, folder, name);

                return NOTHING;
            });
        },
        tree.onError,
    );
}

/** The handlers that change the folders of a tree and the place of what is in them. */
export function treeHandlers(tree: WorkspaceTree): {
    createFolder: TreeHandler;
    renameFolder: TreeHandler;
    deleteFolder: TreeHandler;
    move: TreeHandler;
} {
    return {
        createFolder: createHandler(tree),
        renameFolder: renameHandler(tree),
        deleteFolder: removeHandler(tree),
        move: moveHandler(tree),
    };
}
