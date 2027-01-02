import {
    failure,
    wsCallRequestSchema,
    wsCallSendRequestSchema,
    wsCallStartRequestSchema,
    type Empty,
    type Result,
    type WsCallSendRequest,
    type WsCallStartRequest,
} from '@mandor/ipc';
import {
    type ChannelContracts,
    type EnvironmentPlace,
    methodNamed,
    type OpenedSocket,
    resolveWsCall,
} from '@mandor/runner';
import { OperationError } from '@mandor/transport-async';

import type { CallTurns } from './call-turns.js';
import type { OperationDeps } from './operation-sockets.js';
import { socketAttempt } from './socket-attempt.js';
import { socketRequestOf } from './socket-request.js';

/** What one call needs: what an operation needs, the contracts read and the order asked. */
export type CallDeps = OperationDeps & { contracts: ChannelContracts; turns: CallTurns };

/** A call resolved for one socket never falls into the one that took its place. */
function assertStill(deps: CallDeps, connectionId: string, socket: OpenedSocket): void {
    if (deps.opened.get(connectionId) !== socket) {
        throw new Error('the socket the call was resolved for is gone');
    }
}

async function start(
    deps: CallDeps,
    data: WsCallStartRequest,
    place: EnvironmentPlace,
    socket: OpenedSocket,
): Promise<void> {
    const { connectionId, callId, definition, workspaceId, message } = data;
    // A definition is read off the disk: only a server that is asked needs the channel.
    const channel = definition === undefined ? deps.manager.calls.channel(connectionId) : undefined;
    const where = { root: place.root, workspaceId, definition };
    const { contract, missing } = await deps.contracts.of(where, channel);
    const method = methodNamed(contract, data.method, missing);
    const written =
        message === undefined
            ? undefined
            : await resolveWsCall(place, { ...data, message }, socket, deps.scriptVariables);

    assertStill(deps, connectionId, socket);

    // Cancelled while it was being prepared: it never starts, and the window is told it ended.
    if (!deps.turns.starting.delete(callId)) {
        throw new OperationError('call-ended');
    }

    await deps.manager.calls.start({
        connectionId,
        callId,
        contract,
        method,
        message: written?.message,
        origin: data.origin ?? undefined,
    });
}

/** Starts the call a window asked for, on the channel of its connection. */
export async function startCallOverSocket(deps: CallDeps, raw: unknown): Promise<Result<Empty>> {
    const request = socketRequestOf(wsCallStartRequestSchema, raw, deps.readSecret);

    if (!request.ok) {
        return request;
    }

    const { data, place } = request.value;
    const socket = deps.opened.get(data.connectionId);

    if (socket === undefined) {
        return failure('ws-send-failed', 'the socket is not open');
    }

    deps.turns.starting.add(data.callId);

    return deps.turns.next(data.callId, async () => {
        const started = await socketAttempt('ws-send-failed', () =>
            start(deps, data, place, socket),
        );

        deps.turns.starting.delete(data.callId);

        return started;
    });
}

async function write(
    deps: CallDeps,
    data: WsCallSendRequest,
    place: EnvironmentPlace,
    socket: OpenedSocket,
): Promise<void> {
    const { connectionId, callId } = data;
    const { message } = await resolveWsCall(place, data, socket, deps.scriptVariables);

    assertStill(deps, connectionId, socket);
    await deps.manager.calls.send({
        connectionId,
        callId,
        message,
        origin: data.origin ?? undefined,
    });
}

/** Writes one more message on a call, resolved as a frame of the connection is. */
export async function sendOnCallOverSocket(deps: CallDeps, raw: unknown): Promise<Result<Empty>> {
    const request = socketRequestOf(wsCallSendRequestSchema, raw, deps.readSecret);

    if (!request.ok) {
        return request;
    }

    const { data, place } = request.value;
    const socket = deps.opened.get(data.connectionId);

    if (socket === undefined) {
        return failure('ws-send-failed', 'the socket is not open');
    }

    return deps.turns.next(data.callId, () =>
        socketAttempt('ws-send-failed', () => write(deps, data, place, socket)),
    );
}

/** Says nothing more is to be sent on a call, after what was asked to be sent has left. */
export async function endCallOverSocket(deps: CallDeps, raw: unknown): Promise<Result<Empty>> {
    const request = wsCallRequestSchema.safeParse(raw);

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    const { connectionId, callId } = request.data;

    return deps.turns.next(callId, async () => {
        // The calls of a socket that is gone ended with it.
        if (!deps.opened.has(connectionId)) {
            return failure('grpc-call-ended', 'the call ended with its connection');
        }

        return socketAttempt('ws-send-failed', () => deps.manager.calls.end(request.data));
    });
}

/** Cancels a call at once, whatever is still waiting to be sent on it. */
export async function cancelCallOverSocket(deps: CallDeps, raw: unknown): Promise<Result<Empty>> {
    const request = wsCallRequestSchema.safeParse(raw);

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    const { connectionId, callId } = request.data;

    // Neither will ever send an end: the answer says there is none to wait for.
    if (deps.turns.starting.delete(callId)) {
        return failure('grpc-call-ended', 'cancelled before it started');
    }

    if (!deps.opened.has(connectionId)) {
        return failure('grpc-call-ended', 'the call ended with its connection');
    }

    return socketAttempt('ws-send-failed', () => deps.manager.calls.cancel(request.data));
}
