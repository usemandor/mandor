import { randomUUID } from 'node:crypto';

import { firstErrorMessage, INTROSPECTION_QUERY, schemaOfAnswer } from '@mandor/graphql';
import { failureOf, schemaBytesInForce } from '@mandor/host';
import {
    failure,
    success,
    wsGraphqlSchemaRequestSchema,
    type Err,
    type GraphqlSchemaKept,
    type Result,
    type WsGraphqlSchemaRequest,
} from '@mandor/ipc';
import type { ReadSecretValue } from '@mandor/runner';
import { graphqlSchemaCacheSchema, type GraphqlSchemaCache } from '@mandor/schema';
import {
    graphqlSchemaKey,
    readGraphqlSchemaCache,
    writeGraphqlSchemaCache,
} from '@mandor/store-fs';
import { ConnectionManagerError, OperationError, WsClientError } from '@mandor/transport-async';
import { resolveText, withDefaultScheme } from '@mandor/vars';

import type { OpenedSocket } from './port-socket.js';
import { socketRequestOf, type SocketRequest } from './socket-request.js';
import type { SocketManager } from './socket-manager.js';
import { type SetByScripts, socketScope } from './socket-scope.js';

export type SchemaDeps = {
    manager: SocketManager;
    opened: Map<string, OpenedSocket>;
    readSecret: ReadSecretValue;
    /** What scripts set. Absent: no script runs. */
    scriptVariables?: SetByScripts | undefined;
};

type Asked = SocketRequest<WsGraphqlSchemaRequest>;

const BYTES_PER_MIB = 1_048_576;

/** The introspection as the cache keeps it: loose, so what the server sent is written back whole. */
const INTROSPECTION = graphqlSchemaCacheSchema.shape.introspection;

/**
 * Names the schema kept for what a connection dials: its url as the handshake resolves it, the
 * way a request does, so a request and a connection that dial the same server share what one of
 * them fetched. The url is resolved here: the window never holds what a secret in it is.
 */
async function keyOf(deps: SchemaDeps, { data: input, place }: Asked): Promise<string> {
    const { workspaceId, environmentId } = input;
    const at = { workspaceId, environmentId, parentPath: null };
    const scope = await socketScope(place, at, deps.scriptVariables);
    const url = withDefaultScheme(resolveText(input.url, scope).text, 'ws');

    return graphqlSchemaKey(url, input.environmentId);
}

/** The schema kept for what a connection dials, or nothing when none was ever fetched. */
export async function readSocketSchema(
    deps: SchemaDeps,
    raw: unknown,
): Promise<Result<GraphqlSchemaKept | null>> {
    const asked = socketRequestOf(wsGraphqlSchemaRequestSchema, raw, deps.readSecret);

    if (!asked.ok) {
        return asked;
    }

    try {
        const { data: input, place } = asked.value;
        const key = await keyOf(deps, asked.value);
        const cache = await readGraphqlSchemaCache(place.root, input.workspaceId, key);

        return success(cache === null ? null : { key, cache });
    } catch (error) {
        return failureOf(error);
    }
}

/** The server refused the question, and said why. */
function refusedAsk(error: OperationError): Err {
    const errors = Array.isArray(error.payload) ? error.payload : [error.payload];

    return failure(
        'graphql-introspection',
        firstErrorMessage(errors) ?? 'The server refused the introspection query',
    );
}

/** The server let the question wait past its deadline. */
function lateAsk(): Err {
    return failure('request-timeout', 'The server did not answer the introspection query');
}

/** No socket was open to ask: the window says to connect, the way it does for one main never held. */
function closedAsk(): Err {
    return failure('graphql-schema-closed', 'the socket is not open');
}

/** The connection speaks no GraphQL, so it has no schema to give. */
function notGraphqlAsk(): Err {
    return failure('graphql-connection-not-graphql', 'the connection does not speak GraphQL');
}

const ASK_FAILURES: Partial<Record<OperationError['reason'], (error: OperationError) => Err>> = {
    'connection-lost': closedAsk,
    'connection-not-graphql': notGraphqlAsk,
    rejected: refusedAsk,
    timeout: lateAsk,
};

/**
 * What main throws when it holds no open socket for the connection: none at all, or one between
 * two sockets, waiting to dial again or hanging up.
 */
const NOT_OPEN = [ConnectionManagerError, WsClientError];

/** Why the socket gave no answer; anything else is a send that failed. */
function failureOfAsk(error: unknown): Err {
    if (NOT_OPEN.some((closed) => error instanceof closed)) {
        return closedAsk();
    }

    const known = error instanceof OperationError ? ASK_FAILURES[error.reason]?.(error) : undefined;

    return known ?? failure('ws-send-failed', String(error));
}

/**
 * Asks the open socket for its schema as an operation of its own: silent, so its frames stay off
 * the timeline of the connection, which is for what the person sends and what comes back.
 */
async function askSocket(deps: SchemaDeps, connectionId: string): Promise<Result<unknown>> {
    try {
        return success(
            await deps.manager.startOperation({
                connectionId,
                operationId: randomUUID(),
                payload: { query: INTROSPECTION_QUERY },
                silent: true,
            }),
        );
    } catch (error) {
        return failureOfAsk(error);
    }
}

function introspectionOf(answer: unknown): Result<GraphqlSchemaCache['introspection']> {
    const limit = schemaBytesInForce();

    if (Buffer.byteLength(JSON.stringify(answer)) > limit) {
        return failure(
            'graphql-schema-too-large',
            `The schema is bigger than ${String(limit / BYTES_PER_MIB)} MiB`,
        );
    }

    const found = schemaOfAnswer(typeof answer === 'object' && answer !== null ? answer : {});

    // A schema was built from it, so it holds the `__schema` object the cache asks for.
    return found.ok
        ? success(INTROSPECTION.parse(found.data))
        : failure('graphql-introspection', found.message);
}

/** Asks the open socket for its schema, keeps the answer under what the connection dials, returns it. */
export async function introspectOverSocket(
    deps: SchemaDeps,
    raw: unknown,
): Promise<Result<GraphqlSchemaKept>> {
    const asked = socketRequestOf(wsGraphqlSchemaRequestSchema, raw, deps.readSecret);

    if (!asked.ok) {
        return asked;
    }

    const { data: input, place } = asked.value;

    // A socket main does not hold has nobody to ask: the window says to connect first.
    if (!deps.opened.has(input.connectionId)) {
        return closedAsk();
    }

    try {
        const key = await keyOf(deps, asked.value);
        const answer = await askSocket(deps, input.connectionId);

        if (!answer.ok) {
            return answer;
        }

        const found = introspectionOf(answer.value);

        if (!found.ok) {
            return found;
        }

        const cache = { fetchedAt: new Date().toISOString(), introspection: found.value };

        await writeGraphqlSchemaCache(place.root, input.workspaceId, key, cache);

        return success({ key, cache });
    } catch (error) {
        return failureOf(error);
    }
}
