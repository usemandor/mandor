import type { RepoChange } from '@mandor/git';
import {
    CHANNELS,
    type Empty,
    responseAddRequestSchema,
    responseRemoveRequestSchema,
} from '@mandor/ipc';
import {
    addResponseToRequests,
    itemPlace,
    nodePlaces,
    removeResponseFromRequests,
} from '@mandor/store-fs';

import { rootedHandler } from '../ipc/rooted-handler.js';
import { modelFailure } from '../named-model/model-failure.js';
import { announceImport, unwatched } from '../origin/origin-runtime.js';
import { entitiesOfPaths } from '../repo/entities-of-paths.js';
import { reshapeRepo } from '../repo/reshape-repo.js';

/** Nothing comes back from a change: the answer is that it happened. */
const NOTHING: Empty = {};

function filesOf(root: string, workspaceId: string, paths: readonly string[]): string[] {
    return paths.map((path) => itemPlace(root, workspaceId, path));
}

/** The requests rewritten under the window, read again by it. */
function announceRequests(root: string, workspaceId: string, paths: readonly string[]): void {
    announceImport(root, entitiesOfPaths(filesOf(root, workspaceId, paths)));
}

const addResponseHandler = rootedHandler(
    responseAddRequestSchema,
    async (root, { workspaceId, name, under }) => {
        const change: RepoChange = { kind: 'update-response', name };
        const paths = nodePlaces(root, workspaceId, under);
        const added = await reshapeRepo({ root, paths, change }, () =>
            unwatched(root, () => addResponseToRequests(root, workspaceId, { name, under })),
        );

        announceRequests(root, workspaceId, added.paths);

        return added;
    },
    modelFailure,
);

const removeResponseHandler = rootedHandler(
    responseRemoveRequestSchema,
    async (root, { workspaceId, name, paths }) => {
        const change: RepoChange = { kind: 'update-response', name };
        const places = filesOf(root, workspaceId, paths);

        await reshapeRepo({ root, paths: places, change }, async () => {
            await unwatched(root, () =>
                removeResponseFromRequests(root, workspaceId, { name, paths }),
            );

            return NOTHING;
        });
        announceRequests(root, workspaceId, paths);

        return NOTHING;
    },
    modelFailure,
);

/** The channels that put a shared response on many requests and take it back off. */
export const RESPONSE_CALLS_HANDLERS = [
    [CHANNELS.responseAdd, addResponseHandler],
    [CHANNELS.responseRemove, removeResponseHandler],
] as const;
