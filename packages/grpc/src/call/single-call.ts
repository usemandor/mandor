import { DEFAULT_CONNECT_TIMEOUT_MS } from '../network/grpc-connection.js';
import { GrpcLink } from '../network/grpc-link.js';

import type { GrpcCallOptions } from './call-options.js';
import type { CallRoute } from './call-route.js';
import { GrpcCall } from './grpc-call.js';

/** A connection made for one call and closed with it. */
function ownRoute(link: GrpcLink, connectTimeoutMs: number): CallRoute {
    return {
        dial: link.dial,
        proxy: link.proxy,
        maxReceiveBytes: link.maxReceiveBytes,
        connectTimeoutMs,
        enter: (go) => {
            go();

            return false;
        },
        open: (record, request) => link.stream(record, request),
        leave: (record) => {
            link.close();

            // Closing does not stop an attempt still connecting, which could hang for good.
            if (!record.streamed) {
                link.dial.destroy();
            }
        },
        cut: () => {
            link.dial.destroy();
        },
    };
}

/**
 * A channel of a single call. It is connecting when this returns, and can already be sent to or
 * cancelled. Throws before touching the network when the request cannot be sent.
 */
export function singleCall(options: GrpcCallOptions): GrpcCall {
    const link = new GrpcLink(options);
    const timeoutMs = options.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS;
    const call = new GrpcCall(options, ownRoute(link, timeoutMs));

    call.dispatch();

    return call;
}
