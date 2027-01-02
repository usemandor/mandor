import type { Contract, MethodSummary } from '@mandor/grpc';

/** A call to start on a gRPC connection, its contract already loaded. */
export type StartCallRequest = {
    connectionId: string;
    /** The name the window knows the call by. */
    callId: string;
    contract: Contract;
    method: MethodSummary;
    /** The first message, as JSON; a method that takes one needs it here. */
    message?: string | undefined;
    /** What the call was started from, when the caller named it. */
    origin?: string | undefined;
};

export type SendCallRequest = {
    connectionId: string;
    callId: string;
    message: string;
    origin?: string | undefined;
};

export type CallRequest = { connectionId: string; callId: string };
