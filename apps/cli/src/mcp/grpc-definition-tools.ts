import { grpcDefinitionSchema, newId } from '@mandor/schema';
import {
    deleteGrpcDefinition,
    grpcDefinitionFile,
    listGrpcDefinitions,
    putGrpcDefinition,
    renameGrpcDefinition,
    repoRelative,
    writeGrpcDefinition,
} from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { unreadableField, unreadableFiles } from '../repos/unreadable-files.js';
import { assertStillRead } from './as-read.js';
import {
    grpcContractOfFiles,
    grpcDefinitionEntry,
    heldGrpcDefinition,
} from './held-grpc-definition.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { findWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { validated } from './validated.js';
import { writtenInRepo } from './written-in-repo.js';

const WORKSPACE = z.string().describe('The workspace, by its name or its id.');
const HASH = z.string().describe('The hash list_grpc_definitions or the last write answered.');
const SAVED = z.string().describe('The id of the definition, as list_grpc_definitions gives it.');

const FILES = z
    .array(z.object({ path: z.string(), text: z.string() }))
    .describe(
        'Every .proto of the definition, each with the path its imports name it by and its whole text.',
    );

const LIST_INPUT = toolArguments({
    workspace: WORKSPACE,
    id: z
        .string()
        .optional()
        .describe('With it, that definition comes with its files and the methods they declare.'),
});

const SAVE_INPUT = toolArguments({
    workspace: WORKSPACE,
    id: z.string().optional().describe('The definition to change; without it a new one is saved.'),
    expectedHash: HASH.optional(),
    name: z.string().optional(),
    files: FILES.optional(),
});

const DELETE_INPUT = toolArguments({ workspace: WORKSPACE, id: SAVED, expectedHash: HASH });

/** The name of a definition, as the app checks it. */
const NAMED = grpcDefinitionSchema.pick({ name: true });

type Files = z.infer<typeof FILES>;

function pathsOf({ repo, workspace }: FoundWorkspace, id: string): string[] {
    return [repoRelative(repo.root, grpcDefinitionFile(repo.root, workspace.id, id))];
}

async function listed(context: McpContext, input: z.infer<typeof LIST_INPUT>): Promise<object> {
    const found = await findWorkspace(context, input.workspace);
    const { repo, workspace } = found;

    if (input.id !== undefined) {
        await grpcDefinitionEntry(found, input.id);
        const definition = await heldGrpcDefinition(found, input.id);
        const { methods } = await grpcContractOfFiles(definition.files);

        return { ...definition, methods };
    }

    const { definitions, warnings } = await listGrpcDefinitions(repo.root, workspace.id);
    const entries = await Promise.all(
        definitions.map(async ({ id }) => {
            const { name, hash } = await heldGrpcDefinition(found, id);

            return { id, name, hash };
        }),
    );

    return { definitions: entries, ...unreadableField(unreadableFiles(repo.root, warnings)) };
}

type Saved = z.infer<typeof SAVE_INPUT>;

async function added(context: McpContext, found: FoundWorkspace, input: Saved): Promise<object> {
    if (input.name === undefined || input.files === undefined) {
        throw new Error('A new definition takes a name and its files.');
    }

    const { repo, workspace } = found;
    const { name } = validated(NAMED, { name: input.name }, 'definition');
    const { files, methods } = await grpcContractOfFiles(input.files);
    const id = newId();

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: pathsOf(found, id),
        change: () => ({ kind: 'add-grpc-definition', name }),
        work: async () => {
            await putGrpcDefinition(repo.root, workspace.id, { id, name, files });

            return { id, hash: (await heldGrpcDefinition(found, id)).hash, methods };
        },
    });
}

function changeKind(files: Files | undefined) {
    return files === undefined ? 'rename-grpc-definition' : 'update-grpc-definition';
}

/** A new name, new files or both, over a definition that still says what the agent read. */
async function changed(
    context: McpContext,
    found: FoundWorkspace,
    { id, expectedHash, name, files }: Saved & { id: string },
): Promise<object> {
    if (expectedHash === undefined || (name === undefined && files === undefined)) {
        throw new Error('A change takes the expectedHash, and a name, files or both.');
    }

    const { repo, workspace } = found;
    const entry = await grpcDefinitionEntry(found, id);
    const next = name === undefined ? entry.name : validated(NAMED, { name }, 'definition').name;
    const read = files === undefined ? undefined : await grpcContractOfFiles(files);

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: pathsOf(found, id),
        change: () => ({ kind: changeKind(files), name: next }),
        work: async () => {
            assertStillRead(id, {
                now: (await heldGrpcDefinition(found, id)).hash,
                read: expectedHash,
            });
            await (read === undefined
                ? renameGrpcDefinition(repo.root, workspace.id, id, next)
                : writeGrpcDefinition(repo.root, workspace.id, {
                      id,
                      name: next,
                      files: read.files,
                  }));

            return { id, hash: (await heldGrpcDefinition(found, id)).hash };
        },
    });
}

async function saved(context: McpContext, input: Saved): Promise<object> {
    const found = await findWorkspace(context, input.workspace);
    const { id } = input;

    return id === undefined
        ? added(context, found, input)
        : changed(context, found, { ...input, id });
}

async function deleted(context: McpContext, input: z.infer<typeof DELETE_INPUT>): Promise<object> {
    const found = await findWorkspace(context, input.workspace);
    const { repo, workspace } = found;
    const { id, name } = await grpcDefinitionEntry(found, input.id);

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: pathsOf(found, id),
        change: () => ({ kind: 'delete-grpc-definition', name }),
        work: async () => {
            assertStillRead(id, {
                now: (await heldGrpcDefinition(found, id)).hash,
                read: input.expectedHash,
            });
            await deleteGrpcDefinition(repo.root, workspace.id, id);

            return { deleted: id, name };
        },
    });
}

/** The tools that keep the gRPC definitions of a workspace of Mandor Request. */
export function registerGrpcDefinitionTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'list_grpc_definitions',
        {
            title: 'List the gRPC definitions',
            description:
                'The .proto definitions a workspace keeps, with their ids and hashes; with id, one with its files and the methods they declare.',
            inputSchema: LIST_INPUT,
            annotations: TOOL_HINTS.read,
        },
        async (input) => jsonResult(await listed(context, input)),
    );
    server.registerTool(
        'save_grpc_definition',
        {
            title: 'Save a gRPC definition',
            description:
                'Keeps the texts of .proto files in a workspace, for the definition field of a gRPC request. A new one takes name and files; a change takes id and expectedHash. Texts that read as no contract are refused.',
            inputSchema: SAVE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await saved(context, input)),
    );
    server.registerTool(
        'delete_grpc_definition',
        {
            title: 'Delete a gRPC definition',
            description: 'Takes a definition out of its workspace.',
            inputSchema: DELETE_INPUT,
            annotations: TOOL_HINTS.remove,
        },
        async (input) => jsonResult(await deleted(context, input)),
    );
}
