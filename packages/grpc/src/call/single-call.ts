import { explainReset } from '../channel/explain-reset.js';
import { DEFAULT_CONNECT_TIMEOUT_MS } from '../network/grpc-connection.js';
import { GrpcLink } from '../network/grpc-link.js';

import type { GrpcCallOptions } from './call-options.js';
import type { CallRoute } from './call-route.js';
import { GrpcCall } from './grpc-call.js';

/** A connection made for one call and closed with it. */
function ownRoute(link: GrpcLink, options: GrpcCallOptions): CallRoute {
    return {
        dial: link.dial,
        proxy: link.proxy,
        maxReceiveBytes: link.maxReceiveBytes,
        connectTimeoutMs: options.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS,
        enter: (go) => {
            go();

            return false;
        },
        open: (record, request) => link.stream(record, request),
        explain: (end, patience) => explainReset(end, options, patience),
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
    const call = new GrpcCall(options, ownRoute(link, options));

    call.dispatch();

    return call;
}
