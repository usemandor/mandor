import type { CallRoute } from '../call/call-route.js';
import type { GrpcLink } from '../network/grpc-link.js';

import type { StreamSlots } from './stream-slots.js';

/** A place on the connection of an open channel for one call, which `left` is told it gave up. */
export function channelRoute(link: GrpcLink, slots: StreamSlots, left: () => void): CallRoute {
    let asked: (() => void) | undefined;
    let out = false;

    return {
        dial: link.dial,
        proxy: link.proxy,
        maxReceiveBytes: link.maxReceiveBytes,
        connectTimeoutMs: 0,
        enter: (go) => {
            asked = go;

            return slots.take(go);
        },
        open: (record, request) => {
            out = true;

            return link.stream(record, request);
        },
        // It had a connection, whatever became of it.
        explain: (end) => Promise.resolve(end),
        leave: (record) => {
            left();

            // The server counts the stream until it closes, which may be after the call is over.
            if (!out) {
                // One refused before it asked never stood in the queue.
                if (asked !== undefined) {
                    slots.forget(asked);
                }

                return;
            }

            void record.settled().then(() => {
                slots.free();
            });
        },
        cut: () => undefined,
    };
}
