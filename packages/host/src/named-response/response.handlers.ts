import type { RepoChange } from '@mandor/git';
import {
    CHANNELS,
    type Empty,
    responseCreateRequestSchema,
    responseDeleteRequestSchema,
    responseRenameRequestSchema,
    responseUsesRequestSchema,
} from '@mandor/ipc';
import { responseFileName } from '@mandor/schema';
import {
    componentRenamePlaces,
    createResponses,
    deleteComponent,
    folderOfComponent,
    renameComponent,
    responseUses,
} from '@mandor/store-fs';

import { rootedHandler } from '../ipc/rooted-handler.js';
import { modelFailure } from '../named-model/model-failure.js';
import { levelPlace, linePlace } from '../named-model/model-places.js';
import { announceImport } from '../origin/origin-runtime.js';
import { entitiesOfPaths } from '../repo/entities-of-paths.js';
import { reshapeRepo } from '../repo/reshape-repo.js';
import { callingEntities } from './calling-entities.js';
import { RESPONSE_CALLS_HANDLERS } from './response-calls.handlers.js';
import { RESPONSE_EDIT_HANDLERS } from './response-edit.handlers.js';

/** Nothing comes back from a change: the answer is that it happened. */
const NOTHING: Empty = {};

const createResponseHandler = rootedHandler(
    responseCreateRequestSchema,
    (root, { workspaceId, ...response }) => {
        const { name, folder = '' } = response;
        const paths = [
            linePlace(root, workspaceId, folder, responseFileName(name)),
            levelPlace(root, workspaceId, folder),
        ];
        const change: RepoChange = { kind: 'create-response', name };

        return reshapeRepo({ root, paths, change }, async () => {
            await createResponses(root, workspaceId, [response]);

            return name;
        });
    },
    modelFailure,
);

const deleteResponseHandler = rootedHandler(
    responseDeleteRequestSchema,
    (root, { workspaceId, name, folder }) => {
        const response = { kind: 'response' as const, name };
        // The folder told, or the one that holds it, wherever a move queued ahead has left it.
        const holder = (): string => folder ?? folderOfComponent(root, workspaceId, response);
        const found = (): string[] => [
            linePlace(root, workspaceId, holder(), responseFileName(name)),
            levelPlace(root, workspaceId, holder()),
        ];
        const change: RepoChange = { kind: 'delete-response', name };

        return reshapeRepo({ root, paths: [], found, change }, async () => {
            await deleteComponent(root, workspaceId, response, holder());
            // The requests that call it have no answer now: what the window holds is read again.
            announceImport(root, await callingEntities(root, workspaceId, name));

            return NOTHING;
        });
    },
    modelFailure,
);

const renameResponseHandler = rootedHandler(
    responseRenameRequestSchema,
    async (root, { workspaceId, name, to }) => {
        const response = { kind: 'response' as const, name };
        const places: string[] = [];
        const found = async () => {
            places.push(...(await componentRenamePlaces(root, workspaceId, response, to)));

            return places;
        };

        const change: RepoChange = { kind: 'rename-response', name: to };
        const { renamed } = await reshapeRepo({ root, paths: [], found, change }, () =>
            renameComponent(root, workspaceId, response, to),
        );

        // The requests that call it were rewritten under the window: it reads them again.
        announceImport(root, entitiesOfPaths(places));

        return { renamed };
    },
    modelFailure,
);

const responseUsesHandler = rootedHandler(
    responseUsesRequestSchema,
    (root, { workspaceId, names }) => responseUses(root, workspaceId, names),
);

/** The channels of the shared responses of a workspace, filed with its models. */
export const RESPONSE_HANDLERS = [
    [CHANNELS.responseCreate, createResponseHandler],
    [CHANNELS.responseDelete, deleteResponseHandler],
    [CHANNELS.responseRename, renameResponseHandler],
    [CHANNELS.responseUses, responseUsesHandler],
    ...RESPONSE_EDIT_HANDLERS,
    ...RESPONSE_CALLS_HANDLERS,
] as const;
