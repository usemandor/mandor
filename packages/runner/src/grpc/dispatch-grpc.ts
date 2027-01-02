import type { Contract, GrpcConnection, MethodSummary } from '@mandor/grpc';
import { success, type Result } from '@mandor/ipc';
import type { GrpcBlock } from '@mandor/schema';

import type {
    DispatchContext,
    Dispatched,
    DispatchOverrides,
} from '../request/dispatch-context.js';
import { SPILL_BYTES } from '../request/body-limits.js';
import { diskBodySpill } from '../request/disk-body-spill.js';
import { tightest } from '../request/tightest.js';
import type { WireRequest } from '../request/resolve-request.js';
import { grpcAnswerOf } from './grpc-answer-of.js';
import { GrpcBody } from './grpc-body.js';
import { grpcConnectionOf } from './grpc-connection-of.js';
import { grpcContractOf } from './grpc-contract-of.js';
import { grpcExchange } from './grpc-exchange.js';
import { grpcLiveOf } from './grpc-live.js';
import { grpcMethodOf, serviceNamedBy } from './grpc-method-of.js';
import { GrpcSendError } from './grpc-send-error.js';
import type { GrpcShape } from './grpc-shape.js';

const MIB = 1024 * 1024;

/** What a call receives at most when its request says nothing. */
const DEFAULT_RECEIVE_MIB = 100;

/** The largest length a message can be given: what zero, no limit, asks for. */
const UNLIMITED_BYTES = 2_147_483_647;

/** A gRPC request with its variables resolved. */
export type GrpcSend = {
    wire: WireRequest;
    call: GrpcBlock;
    workspaceId: string;
    maxResponseSizeMiB: number | undefined;
};

type Prepared = {
    connection: GrpcConnection;
    contract: Contract;
    method: MethodSummary;
    shape: GrpcShape;
};

function receiveBytesOf(mib: number = DEFAULT_RECEIVE_MIB): number {
    return mib === 0 ? UNLIMITED_BYTES : Math.min(mib * MIB, UNLIMITED_BYTES);
}

/** Everything a call needs before it is made: how to reach the server and what to say to it. */
async function prepared(
    context: DispatchContext,
    { wire, call, workspaceId, maxResponseSizeMiB }: GrpcSend,
    signal: AbortSignal,
): Promise<Prepared> {
    const maxReceiveBytes = receiveBytesOf(maxResponseSizeMiB);
    const dial = { wire, call, maxReceiveBytes };
    const connection = await grpcConnectionOf(context.networkFor, dial);
    const place = { root: context.place.root, workspaceId, definition: call.definition };
    const { contract, missing } = await grpcContractOf(place, {
        ...connection,
        services: serviceNamedBy(call.method),
        signal,
    });

    return { connection, contract, ...grpcMethodOf(contract, call.method, missing) };
}

/** What leaves is told before anything can fail, so the history knows what it was. */
function tellSent(context: DispatchContext, { url, headers }: WireRequest, bytes: Uint8Array) {
    context.onSent?.({ method: 'POST', url, headers, bytes });
}

function bodyOf(context: DispatchContext, { spillThresholdBytes }: DispatchOverrides): GrpcBody {
    const root = context.bodiesRoot ?? context.place.root;

    return new GrpcBody(spillThresholdBytes ?? SPILL_BYTES, () =>
        diskBodySpill(root, context.hold),
    );
}

/**
 * Sends the call of a gRPC request and answers with it as a response: the code as its status,
 * headers and trailers together, and the messages as its body. A status the server sent is an
 * answer; what kept the call from getting one is a refusal.
 */
export async function dispatchGrpc(
    context: DispatchContext,
    send: GrpcSend,
    overrides: DispatchOverrides,
    signal: AbortSignal,
): Promise<Result<Dispatched>> {
    const { wire, call } = send;
    const message = call.message.trim() === '' ? '{}' : call.message;

    tellSent(context, wire, new TextEncoder().encode(message));

    if (wire.signing !== undefined) {
        throw new GrpcSendError('grpc-signing', 'this auth signs an HTTP request');
    }

    const { connection, contract, method, shape } = await prepared(context, send, signal);
    const requestBodyBytes = contract.encode(method.input, message).length;
    const body = bodyOf(context, overrides);

    try {
        const startedAt = performance.now();
        const transcript = await grpcExchange({
            call: {
                ...connection,
                contract,
                method,
                deadlineMs: call.deadlineMs,
                includeDefaults: call.includeDefaults,
            },
            message,
            transcript: {
                shape,
                body,
                live: grpcLiveOf(context.live, wire.url),
                maxBytes: tightest(connection.maxReceiveBytes, overrides.maxResponseBytes),
            },
            signal,
        });
        const times = { startedAt, endedAt: performance.now() };
        const response = await grpcAnswerOf(transcript, body, {
            ...times,
            requestHeaders: wire.headers,
            requestBodyBytes,
            viaProxy: connection.proxy !== undefined,
            answerType: shape.answerType,
        });

        return success({ bodyType: 'grpc', answerType: shape.answerType, response, url: wire.url });
    } catch (error) {
        await body.abort();

        throw error;
    }
}
