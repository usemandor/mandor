import { loadProtoContract, ContractError } from '@mandor/grpc';
import {
    CHANNELS,
    type Empty,
    type Err,
    failure,
    grpcDefinitionAddRequestSchema,
    grpcDefinitionDeleteRequestSchema,
    grpcDefinitionListRequestSchema,
    grpcDefinitionRenameRequestSchema,
} from '@mandor/ipc';
import { entityNameSchema, type GrpcDefinitionEntry, type GrpcProtoFile } from '@mandor/schema';

import {
    deleteGrpcDefinition,
    grpcDefinitionFile,
    grpcDefinitionsDir,
    listGrpcDefinitions,
    renameGrpcDefinition,
    repoRelative,
    writeGrpcDefinition,
} from '@mandor/store-fs';

import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { failureOf } from '../ipc/failure-of.js';
import { rootedHandler } from '../ipc/rooted-handler.js';
import { schemaBytesInForce } from '../limits/limits-in-force.js';
import { directlyIn, reportUnreadable, type UnreadableDeps } from '../notice/unreadable-files.js';
import { reshapeRepo } from '../repo/reshape-repo.js';
import { ProtoFilesRefusedError } from './proto-files-refused-error.js';
import { readProtoFiles } from './read-proto-files.js';

/** What main decides of the definitions: which files are read is the person's pick. */
export type GrpcDefinitionDeps = UnreadableDeps & {
    choose: (from: 'files' | 'folder') => Promise<readonly string[] | null>;
};

const CHANNEL_NAMES = [
    CHANNELS.grpcDefinitionList,
    CHANNELS.grpcDefinitionAdd,
    CHANNELS.grpcDefinitionRename,
    CHANNELS.grpcDefinitionDelete,
] as const;

const NOTHING: Empty = {};

const PACKAGE = /^\s*package\s+([\w.]+)\s*;/mu;

function repoPathsOf(root: string, workspaceId: string, id: string): string[] {
    return [repoRelative(root, grpcDefinitionFile(root, workspaceId, id))];
}

async function nameOf(root: string, workspaceId: string, id: string): Promise<string> {
    const { definitions } = await listGrpcDefinitions(root, workspaceId);

    return definitions.find((definition) => definition.id === id)?.name ?? '';
}

/** A definition is called by the first package its files declare, or by its first file. */
function nameFor(files: readonly GrpcProtoFile[]): string {
    const declared = files.map((file) => PACKAGE.exec(file.text)?.[1]).find(Boolean);
    const first = files[0]?.path
        .split('/')
        .at(-1)
        ?.replace(/\.proto$/iu, '');
    const name = entityNameSchema.safeParse(declared ?? first);

    // A file with nothing to call it by still needs a name the person can change.
    return name.success ? name.data : 'gRPC';
}

/** What the parser says travels whole: which file and line, and what is wrong there. */
function addFailure(error: unknown): Err {
    if (error instanceof ContractError) {
        return failure('grpc-contract', error.message, error.message);
    }

    if (error instanceof ProtoFilesRefusedError) {
        return failure(error.code, error.message);
    }

    return failureOf(error);
}

function added(root: string, workspaceId: string, name: string, files: GrpcProtoFile[]) {
    return reshapeRepo(
        {
            root,
            paths: (entry: GrpcDefinitionEntry) => repoPathsOf(root, workspaceId, entry.id),
            change: { kind: 'add-grpc-definition', name },
        },
        () => writeGrpcDefinition(root, workspaceId, { name, files }),
    );
}

/** A definition read again takes the new texts and keeps the name the person knows it by. */
async function refreshed(root: string, workspaceId: string, id: string, files: GrpcProtoFile[]) {
    const name = await nameOf(root, workspaceId, id);

    return reshapeRepo(
        {
            root,
            paths: repoPathsOf(root, workspaceId, id),
            change: { kind: 'update-grpc-definition', name },
        },
        () => writeGrpcDefinition(root, workspaceId, { id, name, files }),
    );
}

/** Nothing is written until the texts read as a contract: what was kept stays as it was. */
function addChannel(deps: GrpcDefinitionDeps) {
    return rootedHandler(
        grpcDefinitionAddRequestSchema,
        async (root, { workspaceId, from, replaceId }) => {
            const chosen = await deps.choose(from);

            if (chosen === null) {
                return null;
            }

            const files = await readProtoFiles(chosen, from, schemaBytesInForce());

            await loadProtoContract(files);

            if (replaceId !== undefined) {
                return refreshed(root, workspaceId, replaceId, files);
            }

            return added(root, workspaceId, nameFor(files), files);
        },
        addFailure,
    );
}

function listChannel({ notices, logger }: UnreadableDeps) {
    return rootedHandler(grpcDefinitionListRequestSchema, async (root, { workspaceId }) => {
        const { definitions, warnings } = await listGrpcDefinitions(root, workspaceId);

        reportUnreadable(
            notices,
            logger,
            warnings,
            directlyIn(grpcDefinitionsDir(root, workspaceId)),
        );

        return definitions.map(({ id, name }) => ({ id, name }));
    });
}

const renameChannel = rootedHandler(
    grpcDefinitionRenameRequestSchema,
    (root, { workspaceId, id, name }) =>
        reshapeRepo(
            {
                root,
                paths: repoPathsOf(root, workspaceId, id),
                change: { kind: 'rename-grpc-definition', name },
            },
            async () => {
                await renameGrpcDefinition(root, workspaceId, id, name);

                return NOTHING;
            },
        ),
);

const deleteChannel = rootedHandler(
    grpcDefinitionDeleteRequestSchema,
    async (root, { workspaceId, id }) => {
        const name = await nameOf(root, workspaceId, id);

        return reshapeRepo(
            {
                root,
                paths: repoPathsOf(root, workspaceId, id),
                change: { kind: 'delete-grpc-definition', name },
            },
            async () => {
                await deleteGrpcDefinition(root, workspaceId, id);

                return NOTHING;
            },
        );
    },
);

/**
 * The channels of the definitions a workspace keeps. Files come only from the dialog of the
 * system, every write commits in the act, and no path goes back to the window.
 */
export function registerGrpcDefinitionHandlers(
    ipc: HandlerIpc,
    deps: GrpcDefinitionDeps,
): () => void {
    const list = listChannel(deps);
    const add = addChannel(deps);

    ipc.handle(CHANNELS.grpcDefinitionList, (_event, raw) => list(raw));
    ipc.handle(CHANNELS.grpcDefinitionAdd, (_event, raw) => add(raw));
    ipc.handle(CHANNELS.grpcDefinitionRename, (_event, raw) => renameChannel(raw));
    ipc.handle(CHANNELS.grpcDefinitionDelete, (_event, raw) => deleteChannel(raw));

    return () => {
        for (const channel of CHANNEL_NAMES) {
            ipc.removeHandler(channel);
        }
    };
}
