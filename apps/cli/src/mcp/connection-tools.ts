import {
    connectionSchema,
    type ConnectionTransport,
    DEFAULT_CONNECTION_TRANSPORT,
    FormatError,
    newId,
    parseConnection,
    SCHEME_RULE,
} from '@mandor/schema';
import {
    connectionFile,
    type ConnectionPatch,
    createConnection,
    editConnection,
    readHashed,
    repoRelative,
} from '@mandor/store-fs';
import { addressToKeep } from '@mandor/vars';
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import type { z } from 'zod';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { asRead } from './as-read.js';
import { connectionsNamed, sameNameAs } from './same-name.js';
import { CREATE_CONNECTION_INPUT, UPDATE_CONNECTION_INPUT } from './connection-inputs.js';
import { namedEnvironment } from './environment-tools.js';
import { type McpContext, servedWorkspaces } from './mcp-context.js';
import { connectionIdPlace, nodeIdOf } from './node-place.js';
import { findWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { validated } from './validated.js';
import { assertApp } from './workspace-app.js';
import { writtenInRepo } from './written-in-repo.js';
import { TOOL_HINTS } from './tool-hints.js';

type CreateInput = z.infer<typeof CREATE_CONNECTION_INPUT>;

type UpdateInput = z.infer<typeof UPDATE_CONNECTION_INPUT>;

type Fields = Omit<UpdateInput, 'id' | 'expectedHash'>;

/**
 * What the fields sent change in the file: the environment goes by its id, and `null` takes a
 * field away, which the file writes as the key being gone.
 */
async function changesOf(
    found: FoundWorkspace,
    { environment, ...fields }: Fields,
): Promise<ConnectionPatch> {
    const changes = Object.fromEntries(
        Object.entries(fields).map(([key, value]) => [key, value ?? undefined]),
    ) as ConnectionPatch;

    if (environment === undefined) {
        return changes;
    }

    const environmentId =
        environment === null ? null : (await namedEnvironment(found, environment)).id;

    return { ...changes, environmentId };
}

/** The address as the window keeps it: one sent with no scheme takes the one its type dials. */
function withAddress(changes: ConnectionPatch, current: ConnectionTransport): ConnectionPatch {
    return changes.url === undefined
        ? changes
        : { ...changes, url: addressToKeep(changes.url, changes.transport ?? current) };
}

async function create(
    context: McpContext,
    { workspace: written, ...fields }: CreateInput,
): Promise<CallToolResult> {
    const found = await findWorkspace(context, written);
    const { repo, workspace } = found;

    assertApp(found, 'realtime');

    const id = newId();
    const changes = withAddress(await changesOf(found, fields), DEFAULT_CONNECTION_TRANSPORT);
    const connection = validated(
        connectionSchema,
        { environmentId: null, ...changes, id, headers: changes.headers ?? [] },
        'connection',
    );
    const file = connectionFile(repo.root, workspace.id, id);

    return jsonResult(
        await writtenInRepo({
            repo,
            ended: context.ended,
            paths: [repoRelative(repo.root, file)],
            change: () => ({ kind: 'create-connection', name: connection.name }),
            work: async () => {
                const twins = await connectionsNamed(repo.root, workspace.id, connection.name);

                await createConnection(repo.root, workspace.id, connection);

                return {
                    id: nodeIdOf(workspace.id, id),
                    hash: (await readHashed(file, parseConnection)).hash,
                    ...sameNameAs(twins.map((twin) => nodeIdOf(workspace.id, twin))),
                };
            },
        }),
    );
}

/** A change the domain refuses names only its fields: the rule of the url is said after them. */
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
    { id, expectedHash, ...fields }: UpdateInput,
): Promise<CallToolResult> {
    const place = connectionIdPlace(await servedWorkspaces(context), id);
    const { repo, workspace } = place.found;
    const changes = await changesOf(place.found, fields);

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
                        changes: ({ transport }) => withAddress(changes, transport),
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
                'A WebSocket, Socket.IO, GraphQL, Server-Sent Events, MQTT, STOMP or gRPC connection of a Realtime workspace. Answers its id and hash.',
            inputSchema: CREATE_CONNECTION_INPUT,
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
            inputSchema: UPDATE_CONNECTION_INPUT,
            annotations: TOOL_HINTS.write,
        },
        (input) => update(context, input),
    );
}
