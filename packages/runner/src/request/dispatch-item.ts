import type { Result } from '@mandor/ipc';

import { dispatchGrpc } from '../grpc/dispatch-grpc.js';
import type {
    DispatchContext,
    Dispatched,
    DispatchInput,
    DispatchOverrides,
} from './dispatch-context.js';
import { dispatchHttp } from './dispatch-http.js';
import { resolveRequest } from './resolve-request.js';

export type { DispatchContext, Dispatched, DispatchInput, DispatchOverrides };

/**
 * Takes the request a window shows from its variables to the wire: resolves it against the
 * environment, builds the body, finds how the url reaches the network, sends. A send and a
 * question the app asks on the user's behalf, such as a server's schema, go the same way and so
 * are allowed in by the same rules.
 */
export async function dispatchItem(
    context: DispatchContext,
    input: DispatchInput,
    overrides: DispatchOverrides,
    signal: AbortSignal,
): Promise<Result<Dispatched>> {
    const resolved = await resolveRequest(context.place, input, {
        signal,
        networkFor: context.networkFor,
        oauth: context.oauth,
        guard: context.guard,
        onUnfilled: context.onUnfilled,
    });

    if (!resolved.ok) {
        return resolved;
    }

    const { body, guarded } = resolved.value;

    context.onGuarded?.(guarded);

    // A gRPC call speaks its own protocol: no jar, no implied headers, no redirects.
    if (body.type === 'grpc') {
        const { maxResponseSizeMiB } = input.request.settings;
        const { workspaceId } = input;
        const send = { wire: resolved.value, call: body, workspaceId, maxResponseSizeMiB };

        return dispatchGrpc(context, send, overrides, signal);
    }

    return dispatchHttp(context, input, { ...resolved.value, body }, { overrides, signal });
}
