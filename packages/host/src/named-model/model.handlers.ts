import type { RepoChange } from '@mandor/git';
import {
    CHANNELS,
    type Empty,
    modelCreateRequestSchema,
    modelDeleteRequestSchema,
    modelListRequestSchema,
    modelRenameRequestSchema,
    modelSchemasRequestSchema,
    modelUsesRequestSchema,
} from '@mandor/ipc';
import { modelFileName } from '@mandor/schema';
import {
    componentRenamePlaces,
    createModel,
    deleteComponent,
    folderOfComponent,
    modelUses,
    readModelSchemas,
    readModelTree,
    renameComponent,
} from '@mandor/store-fs';

import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { rootedHandler } from '../ipc/rooted-handler.js';
import { announceImport } from '../origin/origin-runtime.js';
import { RESPONSE_HANDLERS } from '../named-response/response.handlers.js';
import { entitiesOfPaths } from '../repo/entities-of-paths.js';
import { reshapeRepo } from '../repo/reshape-repo.js';
import { MODEL_EDIT_HANDLERS } from './model-edit.handlers.js';
import { modelFailure } from './model-failure.js';
import { levelPlace, linePlace } from './model-places.js';
import { MODEL_TREE_HANDLERS } from './model-tree.handlers.js';

/** Nothing comes back from a change: the answer is that it happened. */
const NOTHING: Empty = {};

const createModelHandler = rootedHandler(
    modelCreateRequestSchema,
    (root, { workspaceId, ...model }) => {
        const { name, folder = '' } = model;
        const paths = [
            linePlace(root, workspaceId, folder, modelFileName(name)),
            levelPlace(root, workspaceId, folder),
        ];
        const change: RepoChange = { kind: 'create-model', name };

        return reshapeRepo({ root, paths, change }, async () => {
            await createModel(root, workspaceId, model);

            return name;
        });
    },
    modelFailure,
);

const deleteModelHandler = rootedHandler(
    modelDeleteRequestSchema,
    (root, { workspaceId, name, folder }) => {
        const model = { kind: 'model' as const, name };
        // The folder told, or the one that holds it, wherever a move queued ahead has left it.
        const holder = (): string => folder ?? folderOfComponent(root, workspaceId, model);
        const found = (): string[] => [
            linePlace(root, workspaceId, holder(), modelFileName(name)),
            levelPlace(root, workspaceId, holder()),
        ];
        const change: RepoChange = { kind: 'delete-model', name };

        return reshapeRepo({ root, paths: [], found, change }, async () => {
            await deleteComponent(root, workspaceId, model, holder());

            return NOTHING;
        });
    },
    modelFailure,
);

const renameModelHandler = rootedHandler(
    modelRenameRequestSchema,
    async (root, { workspaceId, name, to }) => {
        const model = { kind: 'model' as const, name };
        const places: string[] = [];
        const found = async () => {
            places.push(...(await componentRenamePlaces(root, workspaceId, model, to)));

            return places;
        };

        const change: RepoChange = { kind: 'rename-model', name: to };
        const renamed = await reshapeRepo({ root, paths: [], found, change }, () =>
            renameComponent(root, workspaceId, model, to),
        );

        // Requests, messages and models were rewritten under the window: it reads them again.
        announceImport(root, entitiesOfPaths(places));

        return renamed;
    },
    modelFailure,
);

const listModelsHandler = rootedHandler(modelListRequestSchema, (root, { workspaceId }) =>
    readModelTree(root, workspaceId),
);

const modelUsesHandler = rootedHandler(modelUsesRequestSchema, (root, { workspaceId, names }) =>
    modelUses(root, workspaceId, names),
);

const modelSchemasHandler = rootedHandler(
    modelSchemasRequestSchema,
    async (root, { workspaceId }) => {
        const schemas = await readModelSchemas(root, workspaceId);

        return [...schemas].map(([name, schema]) => ({ name, schema }));
    },
);

const HANDLERS = [
    [CHANNELS.modelCreate, createModelHandler],
    [CHANNELS.modelDelete, deleteModelHandler],
    [CHANNELS.modelList, listModelsHandler],
    [CHANNELS.modelRename, renameModelHandler],
    [CHANNELS.modelUses, modelUsesHandler],
    [CHANNELS.modelSchemas, modelSchemasHandler],
    ...MODEL_EDIT_HANDLERS,
    ...MODEL_TREE_HANDLERS,
    // Filed with the models, and moved and foldered by the channels above.
    ...RESPONSE_HANDLERS,
] as const;

/**
 * The channels a renderer uses over the models of a workspace and their folders. Creating,
 * renaming and deleting commit in the act; writing commits once the typing calms.
 */
export function registerModelHandlers(ipc: HandlerIpc): () => void {
    for (const [channel, handler] of HANDLERS) {
        ipc.handle(channel, (_event, raw) => handler(raw));
    }

    return () => {
        for (const [channel] of HANDLERS) {
            ipc.removeHandler(channel);
        }
    };
}
