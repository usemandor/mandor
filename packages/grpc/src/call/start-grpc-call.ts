import type { GrpcCallOptions } from './call-options.js';
import type { GrpcCall } from './grpc-call.js';

/** Starts a call. It is connecting when this resolves, and can already be sent to or cancelled. */
export async function startGrpcCall(options: GrpcCallOptions): Promise<GrpcCall> {
    const { singleCall } = await import('./single-call.js');

    return singleCall(options);
}
