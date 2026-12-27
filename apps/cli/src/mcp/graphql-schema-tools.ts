import { MAX_SCHEMA_BYTES, schemaFromText } from '@mandor/graphql';
import { newId, savedGraphqlSchemaFileSchema } from '@mandor/schema';
import {
    contentHashOf,
    deleteSavedGraphqlSchema,
    listSavedGraphqlSchemas,
    putSavedGraphqlSchema,
    readSavedGraphqlSchema,
    renameSavedGraphqlSchema,
    repoRelative,
    savedGraphqlSchemaFiles,
    writeSavedGraphqlSchema,
} from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { unreadableField, unreadableFiles } from '../repos/unreadable-files.js';
import { assertStillRead } from './as-read.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { findWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { validated } from './validated.js';
import { writtenInRepo } from './written-in-repo.js';

const WORKSPACE = z.string().describe('The workspace, by its name or its id.');
const HASH = z.string().describe('The hash list_graphql_schemas or the last write answered.');
const SAVED = z.string().describe('The id of the saved schema, as list_graphql_schemas gives it.');

const LIST_INPUT = toolArguments({
    workspace: WORKSPACE,
    id: z.string().optional().describe('With it, that schema comes with its SDL.'),
});

const SAVE_INPUT = toolArguments({
    workspace: WORKSPACE,
    id: z.string().optional().describe('The schema to change; without it a new one is saved.'),
    expectedHash: HASH.optional(),
    name: z.string().optional(),
    sdl: z.string().optional().describe('The schema as SDL, or the JSON of an introspection.'),
});

const DELETE_INPUT = toolArguments({ workspace: WORKSPACE, id: SAVED, expectedHash: HASH });

/** The name a schema is kept under, as the app checks it. */
const NAMED = savedGraphqlSchemaFileSchema.pick({ name: true });

/** The entry of a schema that is there; an id the workspace does not have is refused. */
async function entryOf({ repo, workspace }: FoundWorkspace, id: string) {
    const { schemas } = await listSavedGraphqlSchemas(repo.root, workspace.id);
    const found = schemas.find((schema) => schema.id === id);

    if (found === undefined) {
        throw new Error(
            `"${workspace.name}" has no saved GraphQL schema "${id}". list_graphql_schemas gives their ids.`,
        );
    }

    return found;
}

/** The schema with its SDL, and the hash of both, which its next change hands back. */
async function held({ repo, workspace }: FoundWorkspace, id: string) {
    const { name, sdl } = await readSavedGraphqlSchema(
        repo.root,
        workspace.id,
        id,
        MAX_SCHEMA_BYTES,
    );

    return { id, name, sdl, hash: contentHashOf(JSON.stringify([name, sdl])) };
}

/** The SDL the app would keep of this text; one that holds no schema is refused. */
function sdlOf(text: string): string {
    if (Buffer.byteLength(text) > MAX_SCHEMA_BYTES) {
        throw new Error(`The schema is over ${String(MAX_SCHEMA_BYTES)} bytes: nothing was saved.`);
    }

    const read = schemaFromText(text);

    if (!read.ok) {
        throw new Error(
            `This text holds no GraphQL schema (${read.refusal}): ${read.detail ?? 'send its SDL or the JSON of an introspection.'}`,
        );
    }

    return read.sdl;
}

/** Both files of a schema, as the repo names them: one commit carries the two. */
function pathsOf({ repo, workspace }: FoundWorkspace, id: string): string[] {
    const { yaml, sdl } = savedGraphqlSchemaFiles(repo.root, workspace.id, id);

    return [repoRelative(repo.root, sdl), repoRelative(repo.root, yaml)];
}

async function listed(context: McpContext, input: z.infer<typeof LIST_INPUT>): Promise<object> {
    const found = await findWorkspace(context, input.workspace);
    const { repo, workspace } = found;

    if (input.id !== undefined) {
        await entryOf(found, input.id);

        return held(found, input.id);
    }

    const { schemas, warnings } = await listSavedGraphqlSchemas(repo.root, workspace.id);
    const entries = await Promise.all(
        schemas.map(async ({ id }) => {
            const { name, hash } = await held(found, id);

            return { id, name, hash };
        }),
    );

    return { schemas: entries, ...unreadableField(unreadableFiles(repo.root, warnings)) };
}

type Saved = z.infer<typeof SAVE_INPUT>;

async function added(context: McpContext, found: FoundWorkspace, input: Saved): Promise<object> {
    if (input.name === undefined || input.sdl === undefined) {
        throw new Error('A new schema takes a name and its sdl.');
    }

    const { repo, workspace } = found;
    const { name } = validated(NAMED, { name: input.name }, 'schema');
    const sdl = sdlOf(input.sdl);
    const id = newId();

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: pathsOf(found, id),
        change: () => ({ kind: 'import-graphql-schema', name }),
        work: async () => {
            await putSavedGraphqlSchema(repo.root, workspace.id, { id, name, sdl });

            return { id, hash: (await held(found, id)).hash };
        },
    });
}

/** A new name, a new SDL or both, over a schema that still says what the agent read. */
async function changed(
    context: McpContext,
    found: FoundWorkspace,
    { id, expectedHash, name, sdl }: Saved & { id: string },
): Promise<object> {
    if (expectedHash === undefined || (name === undefined && sdl === undefined)) {
        throw new Error('A change takes the expectedHash, and a name, an sdl or both.');
    }

    const { repo, workspace } = found;
    const entry = await entryOf(found, id);
    const next = name === undefined ? entry.name : validated(NAMED, { name }, 'schema').name;
    const text = sdl === undefined ? undefined : sdlOf(sdl);

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: pathsOf(found, id),
        change: () => ({ kind: changeKind(text), name: next }),
        work: async () => {
            assertStillRead(id, { now: (await held(found, id)).hash, read: expectedHash });
            await (text === undefined
                ? renameSavedGraphqlSchema(repo.root, workspace.id, id, next)
                : writeSavedGraphqlSchema(repo.root, workspace.id, { id, name: next, sdl: text }));

            return { id, hash: (await held(found, id)).hash };
        },
    });
}

function changeKind(sdl: string | undefined) {
    return sdl === undefined ? 'rename-graphql-schema' : 'update-graphql-schema';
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
    const { id, name } = await entryOf(found, input.id);

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: pathsOf(found, id),
        change: () => ({ kind: 'delete-graphql-schema', name }),
        work: async () => {
            assertStillRead(id, { now: (await held(found, id)).hash, read: input.expectedHash });
            await deleteSavedGraphqlSchema(repo.root, workspace.id, id);

            return { deleted: id, name };
        },
    });
}

/** The tools that keep the GraphQL schemas of a workspace of either app. */
export function registerGraphqlSchemaTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'list_graphql_schemas',
        {
            title: 'List the saved GraphQL schemas',
            description:
                'The schemas a workspace keeps, with their ids and hashes; with id, one with its SDL.',
            inputSchema: LIST_INPUT,
            annotations: TOOL_HINTS.read,
        },
        async (input) => jsonResult(await listed(context, input)),
    );
    server.registerTool(
        'save_graphql_schema',
        {
            title: 'Save a GraphQL schema',
            description:
                'Keeps a schema in a workspace, for the schema field of a GraphQL request or connection. A new one takes name and sdl; a change takes id and expectedHash.',
            inputSchema: SAVE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await saved(context, input)),
    );
    server.registerTool(
        'delete_graphql_schema',
        {
            title: 'Delete a GraphQL schema',
            description: 'Takes a saved schema out of its workspace.',
            inputSchema: DELETE_INPUT,
            annotations: TOOL_HINTS.remove,
        },
        async (input) => jsonResult(await deleted(context, input)),
    );
}
