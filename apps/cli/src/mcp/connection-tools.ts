import {
    agentAuthConfigSchema,
    CONNECTION_TRANSPORTS,
    connectionSchema,
    FormatError,
    graphqlOptionsSchema,
    newId,
    parseConnection,
} from '@mandor/schema';
import {
    connectionFile,
    createConnection,
    editConnection,
    readHashed,
    repoRelative,
} from '@mandor/store-fs';
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { asRead } from './as-read.js';
import { LINES } from './line-schema.js';
import { CONNECTION_SCRIPTS } from './script-schemas.js';
import { type McpContext, servedWorkspaces } from './mcp-context.js';
import { connectionIdPlace, nodeIdOf } from './node-place.js';
import { findWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { validated } from './validated.js';
import { assertApp } from './workspace-app.js';
import { writtenInRepo } from './written-in-repo.js';
import { TOOL_HINTS } from './tool-hints.js';

/**
 * What a connection may say beside its name, every field optional: an update names what changes,
 * and goes to the file as it came. A field the agent did not send is absent, never `undefined`,
 * which would erase the value there: JSON carries no `undefined`, and `exactOptional` tells the
 * types so.
 */
const CONNECTION_FIELDS = {
    url: z
        .string()
        .exactOptional()
        .describe(
            'ws:// or wss:// for websocket and graphql, http:// or https:// for socketio. May hold {{variables}}.',
        ),
    transport: z
        .enum(CONNECTION_TRANSPORTS)
        .exactOptional()
        .describe('websocket when a new connection names none.'),
    graphql: graphqlOptionsSchema
        .strict()
        .exactOptional()
        .describe(
            'The settings of a graphql connection: protocol (auto, graphql-transport-ws or graphql-ws), connectionParams (JSON text, may hold {{variables}}), ackTimeoutMs and schema (the id of a schema saved in the workspace). An update sends the group whole.',
        ),
    headers: LINES.describe('The headers of the handshake.'),
    params: LINES.describe('The query the connection dials with, after what the url carries.'),
    description: z.string().exactOptional().describe('What the connection is for, in markdown.'),
    auth: agentAuthConfigSchema.exactOptional().describe('Absent inherits from the workspace.'),
    scripts: CONNECTION_SCRIPTS.exactOptional().describe(
        'JavaScript run on connect and on each message. Mandor runs a script only once the person approves it.',
    ),
};

const CREATE_INPUT = z.strictObject({
    workspace: z.string().describe('The Realtime workspace, by its name or its id.'),
    name: z.string(),
    ...CONNECTION_FIELDS,
});

const UPDATE_INPUT = z.strictObject({
    id: z.string().describe('The id list_connections gives.'),
    expectedHash: z.string().describe('The hash list_connections or the last write answered.'),
    name: z.string().exactOptional(),
    ...CONNECTION_FIELDS,
});

type CreateInput = z.infer<typeof CREATE_INPUT>;

type UpdateInput = z.infer<typeof UPDATE_INPUT>;

/** The rule a url breaks most: the scheme is the transport's, and a field alone does not say so. */
const SCHEME_RULE =
    'A websocket dials ws:// or wss://, and so does a graphql connection; socketio dials http:// or https://.';

async function create(
    context: McpContext,
    { workspace: written, ...fields }: CreateInput,
): Promise<CallToolResult> {
    const found = await findWorkspace(context, written);
    const { repo, workspace } = found;

    assertApp(found, 'realtime');

    const id = newId();
    const connection = validated(
        connectionSchema,
        { ...fields, id, headers: fields.headers ?? [], environmentId: null },
        'connection',
        SCHEME_RULE,
    );
    const file = connectionFile(repo.root, workspace.id, id);

    return jsonResult(
        await writtenInRepo({
            repo,
            ended: context.ended,
            paths: [repoRelative(repo.root, file)],
            change: () => ({ kind: 'create-connection', name: connection.name }),
            work: async () => {
                await createConnection(repo.root, workspace.id, connection);

                return {
                    id: nodeIdOf(workspace.id, id),
                    hash: (await readHashed(file, parseConnection)).hash,
                };
            },
        }),
    );
}

/** A change the domain refuses, told with the rule an agent is likeliest to have missed. */
function refusedChange(error: unknown): never {
    if (error instanceof FormatError) {
        throw new Error(
            `The connection is not valid: ${error.issues.join(', ')}.\n${SCHEME_RULE}`,
            { cause: error },
        );
    }

    throw error;
}

async function update(
    context: McpContext,
    { id, expectedHash, ...changes }: UpdateInput,
): Promise<CallToolResult> {
    const place = connectionIdPlace(await servedWorkspaces(context), id);
    const { repo, workspace } = place.found;

    return jsonResult(
        await writtenInRepo({
            repo,
            ended: context.ended,
            paths: [repoRelative(repo.root, connectionFile(repo.root, workspace.id, place.path))],
            change: ({ name }) => ({ kind: 'update-connection', name }),
            work: async () => {
                const edited = await asRead(id, () =>
                    editConnection(repo.root, workspace.id, place.path, {
                        expectedHash,
                        changes,
                    }),
                ).catch(refusedChange);

                return { id, hash: edited.hash, name: edited.value.name };
            },
        }),
    );
}

/** The tools that write the connections of Mandor Realtime. */
export function registerConnectionTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_connection',
        {
            title: 'Create a connection',
            description:
                'A WebSocket, Socket.IO or GraphQL connection of a Realtime workspace. Answers its id and hash.',
            inputSchema: CREATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        (input) => create(context, input),
    );
    server.registerTool(
        'update_connection',
        {
            title: 'Update a connection',
            description:
                'Changes only the fields sent and keeps the rest. Refused if the connection changed since you read it: list_connections again, and retry with the new hash.',
            inputSchema: UPDATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        (input) => update(context, input),
    );
}
