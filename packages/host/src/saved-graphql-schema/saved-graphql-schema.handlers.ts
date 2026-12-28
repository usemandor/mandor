import {
    CHANNELS,
    failure,
    savedGraphqlSchemaDeleteRequestSchema,
    savedGraphqlSchemaImportRequestSchema,
    savedGraphqlSchemaListRequestSchema,
    savedGraphqlSchemaReadRequestSchema,
    savedGraphqlSchemaRenameRequestSchema,
    type Empty,
    type Err,
} from '@mandor/ipc';
import type { SavedGraphqlSchemaEntry } from '@mandor/schema';
import {
    deleteSavedGraphqlSchema,
    listSavedGraphqlSchemas,
    readSavedGraphqlSchema,
    renameSavedGraphqlSchema,
    repoRelative,
    savedGraphqlSchemaFiles,
    writeSavedGraphqlSchema,
    savedGraphqlSchemasDir,
} from '@mandor/store-fs';

import { failureOf } from '../ipc/failure-of.js';
import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { rootedHandler } from '../ipc/rooted-handler.js';
import { schemaBytesInForce } from '../limits/limits-in-force.js';
import { directlyIn, reportUnreadable, type UnreadableDeps } from '../notice/unreadable-files.js';
import { reshapeRepo } from '../repo/reshape-repo.js';
import { GraphqlSchemaRefusedError } from './graphql-schema-refused-error.js';
import type { SchemaFile } from './read-schema-file.js';

/**
 * What the schemas need that main decides: the file the user picks, which only the dialog of the
 * system names, and the name a file whose own name is blank goes by, in the language spoken now.
 */
export type SavedGraphqlSchemaHandlerDeps = UnreadableDeps & {
    chooseFile: () => Promise<string | null>;
    untitled: () => string;
};

/** The channels of the saved schemas, and the order they are taken down in. */
const CHANNEL_NAMES = [
    CHANNELS.savedGraphqlSchemaList,
    CHANNELS.savedGraphqlSchemaRead,
    CHANNELS.savedGraphqlSchemaImport,
    CHANNELS.savedGraphqlSchemaRename,
    CHANNELS.savedGraphqlSchemaDelete,
] as const;

/** Nothing comes back from a write: the answer is that it happened. */
const NOTHING: Empty = {};

/** Both files of a schema, as the repo names them: one commit carries the two. */
function repoPathsOf(root: string, workspaceId: string, id: string): string[] {
    const { yaml, sdl } = savedGraphqlSchemaFiles(root, workspaceId, id);

    return [repoRelative(root, sdl), repoRelative(root, yaml)];
}

/** The name a schema goes by on disk, for its commit; `''` when its file cannot say. */
async function nameOf(root: string, workspaceId: string, id: string): Promise<string> {
    const { schemas } = await listSavedGraphqlSchemas(root, workspaceId);

    return schemas.find((schema) => schema.id === id)?.name ?? '';
}

/** A file that holds no schema refuses with its own code; anything else, as any handler does. */
function importFailure(error: unknown): Err {
    if (error instanceof GraphqlSchemaRefusedError) {
        return failure(error.code, error.message);
    }

    return failureOf(error);
}

function kept(root: string, workspaceId: string, file: SchemaFile) {
    return reshapeRepo(
        {
            root,
            paths: (entry: SavedGraphqlSchemaEntry) => repoPathsOf(root, workspaceId, entry.id),
            change: { kind: 'import-graphql-schema', name: file.name },
        },
        () => writeSavedGraphqlSchema(root, workspaceId, file),
    );
}

/** A schema that is there takes the SDL of the file and keeps the name the user knows it by. */
async function replaced(root: string, workspaceId: string, id: string, sdl: string) {
    const name = await nameOf(root, workspaceId, id);

    return reshapeRepo(
        {
            root,
            paths: repoPathsOf(root, workspaceId, id),
            change: { kind: 'update-graphql-schema', name },
        },
        () => writeSavedGraphqlSchema(root, workspaceId, { id, sdl }),
    );
}

function importChannel(deps: SavedGraphqlSchemaHandlerDeps) {
    return rootedHandler(
        savedGraphqlSchemaImportRequestSchema,
        async (root, { workspaceId, replaceId }) => {
            const path = await deps.chooseFile();

            if (path === null) {
                return null;
            }

            // It carries `graphql`, which loads with the first schema read, not with main.
            const { readSchemaFile } = await import('./read-schema-file.js');
            const file = await readSchemaFile(path, deps.untitled());

            if (replaceId === undefined) {
                return kept(root, workspaceId, file);
            }

            return replaced(root, workspaceId, replaceId, file.sdl);
        },
        importFailure,
    );
}

function listChannel({ notices, logger }: UnreadableDeps) {
    return rootedHandler(savedGraphqlSchemaListRequestSchema, async (root, { workspaceId }) => {
        const { schemas, warnings } = await listSavedGraphqlSchemas(root, workspaceId);

        reportUnreadable(
            notices,
            logger,
            warnings,
            directlyIn(savedGraphqlSchemasDir(root, workspaceId)),
        );

        return schemas.map(({ id, name }) => ({ id, name }));
    });
}

const readChannel = rootedHandler(
    savedGraphqlSchemaReadRequestSchema,
    (root, { workspaceId, id }) =>
        readSavedGraphqlSchema(root, workspaceId, id, schemaBytesInForce()),
);

const renameChannel = rootedHandler(
    savedGraphqlSchemaRenameRequestSchema,
    (root, { workspaceId, id, name }) =>
        reshapeRepo(
            {
                root,
                paths: repoPathsOf(root, workspaceId, id),
                change: { kind: 'rename-graphql-schema', name },
            },
            async () => {
                await renameSavedGraphqlSchema(root, workspaceId, id, name);

                return NOTHING;
            },
        ),
);

const deleteChannel = rootedHandler(
    savedGraphqlSchemaDeleteRequestSchema,
    async (root, { workspaceId, id }) => {
        const name = await nameOf(root, workspaceId, id);

        return reshapeRepo(
            {
                root,
                paths: repoPathsOf(root, workspaceId, id),
                change: { kind: 'delete-graphql-schema', name },
            },
            async () => {
                await deleteSavedGraphqlSchema(root, workspaceId, id);

                return NOTHING;
            },
        );
    },
);

/**
 * The five channels both apps use over the GraphQL schemas a workspace keeps. Every write commits
 * in the act, the two files of the schema in one commit. A file comes only from the dialog of the
 * system, and what goes back to the window is the id and the name: never a path.
 */
export function registerSavedGraphqlSchemaHandlers(
    ipc: HandlerIpc,
    deps: SavedGraphqlSchemaHandlerDeps,
): () => void {
    const list = listChannel(deps);
    const importSchema = importChannel(deps);

    ipc.handle(CHANNELS.savedGraphqlSchemaList, (_event, raw) => list(raw));
    ipc.handle(CHANNELS.savedGraphqlSchemaRead, (_event, raw) => readChannel(raw));
    ipc.handle(CHANNELS.savedGraphqlSchemaImport, (_event, raw) => importSchema(raw));
    ipc.handle(CHANNELS.savedGraphqlSchemaRename, (_event, raw) => renameChannel(raw));
    ipc.handle(CHANNELS.savedGraphqlSchemaDelete, (_event, raw) => deleteChannel(raw));

    return () => {
        for (const channel of CHANNEL_NAMES) {
            ipc.removeHandler(channel);
        }
    };
}
