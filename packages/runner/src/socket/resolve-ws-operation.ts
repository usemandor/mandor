import { graphqlOperationRequest, runOperationKind } from '@mandor/graphql';
import type { WsOperationStartRequest } from '@mandor/ipc';
import type { EnvironmentPlace } from '../environment/environment-scope.js';
import { itemParentOf } from '@mandor/schema';

import {
    heldBy,
    resolverOf,
    type SentThrough,
    type Withheld,
    withheldIn,
} from './resolve-ws-send.js';
import type { SocketStartOperation } from './socket-requests.js';
import { type SetByScripts, socketScope } from './socket-scope.js';

/**
 * The operation the port puts on the wire, built here and only here. The renderer hands over the
 * block as written and where it belongs, never resolved text. Only the variables resolve: the
 * query is GraphQL as written, its `$name` are not ours and a `{{` in it is a string.
 *
 * A subscription goes, since a socket is what it lives on. What cannot go is a query that does
 * not parse and variables that are not an object, which throw a `GraphqlPayloadError`: the common
 * servers close the whole line on them, and every operation running on it with it.
 *
 * Only a subscription resumes when the socket comes back: a write asked for again is done twice,
 * so a query or a mutation that was running is given up as lost instead. The kind is the one of
 * the operation the document runs, the same the server picks.
 */
export async function resolveWsOperation(
    place: EnvironmentPlace,
    input: WsOperationStartRequest,
    socket: SentThrough,
    scriptValues?: SetByScripts,
): Promise<SocketStartOperation & Withheld> {
    const at = {
        workspaceId: input.workspaceId,
        environmentId: socket.environmentId,
        parentPath: itemParentOf(input.itemPath),
    };
    const scope = await socketScope(place, at, scriptValues);
    const withheld = new Set<string>();
    const resolve = resolverOf(scope, socket.secretsOff, withheld);
    const { query, variables, operationName } = input.block;

    return {
        connectionId: input.connectionId,
        operationId: input.operationId,
        payload: graphqlOperationRequest(
            { query, variables: resolve(variables), operationName },
            { subscriptions: true, asWritten: false },
        ),
        origin: input.origin ?? undefined,
        resume: runOperationKind(query, operationName) === 'subscription',
        // Last: the variables above have resolved by now, so their names are in.
        ...withheldIn(withheld, heldBy(place, scope, socket)),
    };
}
