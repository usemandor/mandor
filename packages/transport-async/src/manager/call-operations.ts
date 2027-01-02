import type { CallReport, GrpcCall, GrpcChannel } from '@mandor/grpc';

import { WsClientError } from '../client/ws-client-error.js';
import { GrpcDownError } from '../grpc/grpc-down-error.js';
import type { GrpcStatus } from '../grpc/grpc-frame.js';
import type { LiveCall } from './call-book.js';
import { callRecord, recordOfReport, writtenRecord } from './call-records.js';
import type { SendCallRequest, StartCallRequest } from './call-requests.js';
import type { LiveConnection } from './live-connection.js';
import { OperationError } from './operation-error.js';

/** The open channel of a connection. Only a gRPC one has it. */
export function grpcChannelOf(connection: LiveConnection): GrpcChannel {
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

/** Said after calls left the book: a connection that gave up is held until its last one ends. */
export function callsEnded(connection: LiveConnection): void {
    if (connection.calls.size === 0) {
        connection.whenCallsEnd?.();
    }
}

/** What a report changes of the book, once its line is written. */
const AFTER: Readonly<
    Partial<Record<CallReport['kind'], (connection: LiveConnection, live: LiveCall) => void>>
> = {
    end: (connection, { callId }) => {
        connection.calls.delete(callId);
        callsEnded(connection);
    },
    sent: sayHalfClose,
    // What never left took with it the half-close said after it.
    unsent: (_connection, live) => {
        live.owesHalfClose = false;
    },
};

function heard(connection: LiveConnection, callId: string, report: CallReport): void {
    const live = connection.calls.get(callId);

    if (live === undefined) {
        return;
    }

    const record = recordOfReport(live, report);

    if (record !== undefined) {
        connection.batcher.record(record);
    }

    AFTER[report.kind]?.(connection, live);
}

/**
 * Writes the half-close a call owes once everything sent before it is on the timeline: the
 * timeline says what left in the order it left. One whose message never left is never said.
 */
function sayHalfClose(connection: LiveConnection, live: LiveCall): void {
    if (!live.owesHalfClose || live.pending.size > 0 || live.call.waiting) {
        return;
    }

    live.owesHalfClose = false;
    connection.batcher.record(callRecord(live, { direction: 'out', frame: 'half-close' }));
}

/** A call the server had no stream for has gone out: the timeline says it started. */
function wentOut(connection: LiveConnection, callId: string): void {
    const live = connection.calls.get(callId);

    if (live === undefined) {
        return;
    }

    connection.batcher.record(callRecord(live, { direction: 'out', frame: 'start' }));
    sayHalfClose(connection, live);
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
    const channel = grpcChannelOf(connection);
    const { callId, contract, method, message, origin } = request;
    const name = method.path.slice(1);
    const settings = connection.request.grpc;
    const line = connection.client;
    const book = { callId, line, method: name, origin, pending: new Map(), owesHalfClose: false };
    const call = channel.call({
        contract,
        method,
        deadlineMs: settings?.deadlineMs,
        includeDefaults: settings?.includeDefaults,
        onReport: (report) => {
            heard(connection, callId, report);
        },
        onWaiting: (waiting) => {
            if (!waiting) {
                wentOut(connection, callId);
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
    live.owesHalfClose = true;
    sayHalfClose(connection, live);
}

/** The end of a cancelled call arrives as any other, with what did not leave before it. */
export function cancelCall(connection: LiveConnection, callId: string): void {
    liveCall(connection, callId).call.cancel();
}

/** How a call this side gave up on ended, and what took a lost one with it. */
type GivenUp = { frame: 'end' | 'lost'; status: GrpcStatus | undefined };

const CANCELLED: GrpcStatus = {
    code: 1,
    name: 'CANCELLED',
    message: 'Cancelled on client',
    source: 'client',
};

/**
 * Gives up calls, each with its last line: what was not said sent did not leave. None of them is
 * asked again, and nothing more of them is told.
 */
function giveUp(
    connection: LiveConnection,
    calls: Iterable<LiveCall>,
    { frame, status }: GivenUp,
): void {
    for (const live of calls) {
        for (const index of [...live.pending.keys()]) {
            connection.batcher.record({ ...writtenRecord(live, index), unsent: true });
        }

        connection.batcher.record(callRecord(live, { direction: 'in', frame, status }));
        live.call.dispose();
        connection.calls.delete(live.callId);
    }
}

/** What a line that went is to a call on it: gRPC's UNAVAILABLE, with the words of the drop. */
function causeOf({ lastError }: LiveConnection): GrpcStatus | undefined {
    if (!(lastError instanceof Error)) {
        return undefined;
    }

    return { code: 14, name: 'UNAVAILABLE', message: lastError.message, source: 'client' };
}

/** Ends every call still alive as cancelled by this side: its connection is being let go. */
export function cancelCalls(connection: LiveConnection): void {
    giveUp(connection, connection.calls.values(), { frame: 'end', status: CANCELLED });
}

/**
 * Gives up as lost the calls of the line that dropped: nobody knows how they ended. A server that
 * said goodbye leaves those in flight to finish, on that line and on no other that drops later.
 */
export function cutDroppedCalls(connection: LiveConnection): void {
    const { client, lastError } = connection;

    if (lastError instanceof GrpcDownError && lastError.down === 'goaway') {
        return;
    }

    const dropped = [...connection.calls.values()].filter(({ line }) => line === client);

    giveUp(connection, dropped, { frame: 'lost', status: causeOf(connection) });
}
