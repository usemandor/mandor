import type { CallReport, GrpcCall, GrpcChannel } from '@mandor/grpc';

import { WsClientError } from '../client/ws-client-error.js';
import { GrpcDownError } from '../grpc/grpc-down-error.js';
import type { LiveCall } from './call-book.js';
import { callRecord, recordOfReport, writtenRecord } from './call-records.js';
import type { SendCallRequest, StartCallRequest } from './call-requests.js';
import type { LiveConnection } from './live-connection.js';
import { OperationError } from './operation-error.js';

/** The open channel of a connection. Only a gRPC one has it. */
export function channelOf(connection: LiveConnection): GrpcChannel {
    if (connection.request.transport !== 'grpc') {
        throw new OperationError('connection-not-grpc');
    }

    const channel = connection.client.grpc;

    if (channel === undefined) {
        throw new WsClientError('send', connection.client.state);
    }

    return channel;
}

function liveCall(connection: LiveConnection, callId: string): LiveCall {
    const live = connection.calls.get(callId);

    if (live === undefined) {
        throw new OperationError('call-ended');
    }

    return live;
}

function heard(connection: LiveConnection, callId: string, report: CallReport): void {
    const live = connection.calls.get(callId);

    if (live === undefined) {
        return;
    }

    const record = recordOfReport(live, report);

    if (report.kind === 'end') {
        connection.calls.delete(callId);
    }

    if (record !== undefined) {
        connection.batcher.record(record);
    }
}

/** Writes one message; what cannot be written throws and leaves no trace. */
function write(call: GrpcCall, live: LiveCall, message: string, origin: string | undefined): void {
    live.pending.set(call.send(message), { text: message, origin });
}

/**
 * Starts a call on the open channel. A message the contract cannot take refuses the whole call:
 * nothing goes out and nothing is recorded. A call the server has no stream for is told as
 * waiting, and as started only once it goes out.
 */
export function startCall(connection: LiveConnection, request: StartCallRequest): void {
    const channel = channelOf(connection);
    const { callId, contract, method, message, origin } = request;
    const name = method.path.slice(1);
    const settings = connection.request.grpc;
    const book = { callId, method: name, origin, pending: new Map() };
    const call = channel.call({
        contract,
        method,
        deadlineMs: settings?.deadlineMs,
        includeDefaults: settings?.includeDefaults,
        onReport: (report) => {
            heard(connection, callId, report);
        },
        onWaiting: (waiting) => {
            if (!waiting && connection.calls.has(callId)) {
                connection.batcher.record(callRecord(book, { direction: 'out', frame: 'start' }));
            }
        },
    });
    const live: LiveCall = { ...book, call };

    try {
        if (message !== undefined) {
            write(call, live, message, origin);
        }
    } catch (error) {
        call.dispose();
        throw error;
    }

    const frame = call.waiting ? 'waiting' : 'start';

    connection.calls.set(callId, live);
    connection.batcher.record(callRecord(live, { direction: 'out', frame }));
}

export function sendOnCall(connection: LiveConnection, request: SendCallRequest): void {
    const live = liveCall(connection, request.callId);

    write(live.call, live, request.message, request.origin);
}

/** Says this side sends no more; asked twice, it is said once. */
export function endSending(connection: LiveConnection, callId: string): void {
    const live = liveCall(connection, callId);

    if (!live.call.writable) {
        return;
    }

    live.call.end();
    connection.batcher.record(callRecord(live, { direction: 'out', frame: 'half-close' }));
}

/** The end of a cancelled call arrives as any other, with what did not leave before it. */
export function cancelCall(connection: LiveConnection, callId: string): void {
    liveCall(connection, callId).call.cancel();
}

/**
 * Gives up every call still alive as lost: what was not said sent did not leave, and nobody knows
 * how the call ended. None of them is asked again.
 */
export function cutCalls(connection: LiveConnection): void {
    for (const [callId, live] of connection.calls) {
        for (const index of [...live.pending.keys()]) {
            connection.batcher.record({ ...writtenRecord(live, index), unsent: true });
        }

        connection.batcher.record(callRecord(live, { direction: 'in', frame: 'lost' }));
        live.call.dispose();
        connection.calls.delete(callId);
    }
}

/** A drop cuts the calls, unless the server said goodbye: then those in flight still finish. */
export function cutDroppedCalls(connection: LiveConnection): void {
    const { lastError } = connection;

    if (lastError instanceof GrpcDownError && lastError.down === 'goaway') {
        return;
    }

    cutCalls(connection);
}
