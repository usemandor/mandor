import { INTROSPECTION_QUERY } from '@mandor/graphql';
import { schemaBytesInForce, type HandlerIpc } from '@mandor/host';
import {
    CHANNELS,
    failure,
    graphqlSchemaReadRequestSchema,
    success,
    type Channel,
    type Err,
    type GraphqlIntrospectRequest,
    type GraphqlSchemaKept,
    type Result,
} from '@mandor/ipc';
import { httpSendOf } from '@mandor/schema';
import {
    dispatchItem,
    type DispatchContext,
    failureOfSend,
    type HttpSendRequest,
    questionGuard,
    resolveRequest,
    type ScriptVariables,
    type SendGuard,
} from '@mandor/runner';
import {
    graphqlSchemaKey,
    readGraphqlSchemaCache,
    writeGraphqlSchemaCache,
} from '@mandor/store-fs';

import { inOpenOrigin } from '../request/in-open-origin.js';
import type { SendDeps } from '../request/run-send.js';
import { introspectionOf } from './introspection-of.js';

const CHANNEL_LIST: Channel[] = [CHANNELS.graphqlSchemaRead, CHANNELS.graphqlIntrospect];

/** What a question asks of the app: what every request asks, and what scripts set. */
type QuestionDeps = SendDeps & { scriptVariables: Pick<ScriptVariables, 'values'> };

/** What a question is dispatched with: its guard, the one its url is known by too. */
type QuestionContext = DispatchContext & { guard: SendGuard };

type Work<T> = (
    context: QuestionContext,
    input: GraphqlIntrospectRequest,
    signal: AbortSignal,
) => Promise<Result<T>>;

/**
 * The request as the question of its schema: a POST of the introspection query to its url. The
 * body on screen is not part of the question, and an undefined variable in it must not refuse it.
 * Nor is the largest answer the request takes: a schema has a limit of its own.
 */
function questionOf(input: GraphqlIntrospectRequest): Omit<HttpSendRequest, 'sendId'> {
    const request = httpSendOf(input.request);
    const body = { type: 'graphql' as const, query: INTROSPECTION_QUERY, variables: '' };
    const settings = { ...request.settings, maxResponseSizeMiB: 0 };

    return { ...input, request: { ...request, method: 'POST', body, settings } };
}

/**
 * Why a question failed. Asking a server for its schema is a query: it writes nothing, cut or
 * not. An answer over the size went past the limit of the schemas, never past one of the request.
 */
function failureOfQuestion(error: unknown, { sendReasonOf }: SendDeps['transport']): Err {
    const failed = failureOfSend(error, sendReasonOf, { writes: false });

    if (failed.error.code !== 'request-too-large') {
        return failed;
    }

    return failure('graphql-schema-too-large', failed.error.message);
}

async function keyOf(
    context: QuestionContext,
    input: GraphqlIntrospectRequest,
): Promise<Result<string>> {
    const resolved = await resolveRequest(context.place, questionOf(input), {
        auth: 'skip',
        guard: context.guard,
        networkFor: context.networkFor,
        oauth: context.oauth,
    });

    return resolved.ok
        ? success(graphqlSchemaKey(resolved.value.url, input.environmentId))
        : resolved;
}

const readSchema: Work<GraphqlSchemaKept | null> = async (context, input) => {
    const key = await keyOf(context, input);

    // A request that cannot be resolved has no server yet, so nothing is kept for it.
    if (!key.ok) {
        return success(null);
    }

    const cache = await readGraphqlSchemaCache(context.place.root, input.workspaceId, key.value);

    return success(cache === null ? null : { key: key.value, cache });
};

const introspect: Work<GraphqlSchemaKept> = async (context, input, signal) => {
    const key = await keyOf(context, input);

    if (!key.ok) {
        return key;
    }

    const limit = schemaBytesInForce();
    const dispatched = await dispatchItem(
        context,
        questionOf(input),
        {
            // Nothing names a schema spilled to disk, so nothing would remove it: past the most
            // main reads, the question dies instead, and no byte of it is kept.
            spillThresholdBytes: limit + 1,
            maxResponseBytes: limit,
        },
        signal,
    );

    if (!dispatched.ok) {
        return dispatched;
    }

    const found = introspectionOf(dispatched.value.response);

    if (!found.ok) {
        return failure('graphql-introspection', found.message);
    }

    const cache = { fetchedAt: new Date().toISOString(), introspection: found.introspection };

    await writeGraphqlSchemaCache(context.place.root, input.workspaceId, key.value, cache);

    return success({ key: key.value, cache });
};

/**
 * The two channels of the schema of a server: read the one kept, and ask the server for it again.
 * The question travels the way a send does, so it is let in by the same rules, and it is not a
 * send: it is never written to the history. The disposer cuts what is still in flight.
 */
export function registerGraphqlHandlers(ipc: HandlerIpc, deps: QuestionDeps): () => void {
    const inflight = new Set<AbortController>();

    function handle<T>(channel: Channel, work: Work<T>): void {
        ipc.handle(channel, async (_event, raw): Promise<Result<T>> => {
            const read = inOpenOrigin(graphqlSchemaReadRequestSchema, raw, deps.readSecret);

            if (!read.ok) {
                return read;
            }

            const { input, place } = read.value;
            const controller = new AbortController();
            const { networkFor, transport, oauth } = deps;

            inflight.add(controller);

            try {
                const guard = await questionGuard(deps.scriptVariables, place, questionOf(input));
                const context = { place, networkFor, transport, oauth, guard };

                return await work(context, input, controller.signal);
            } catch (error) {
                return failureOfQuestion(error, deps.transport);
            } finally {
                inflight.delete(controller);
            }
        });
    }

    handle(CHANNELS.graphqlSchemaRead, readSchema);
    handle(CHANNELS.graphqlIntrospect, introspect);

    return () => {
        for (const controller of inflight) {
            controller.abort();
        }

        inflight.clear();
        CHANNEL_LIST.forEach((channel) => {
            ipc.removeHandler(channel);
        });
    };
}
