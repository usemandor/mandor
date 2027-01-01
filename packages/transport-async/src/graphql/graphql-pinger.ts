import type { KeepaliveSocket } from '../client/keepalive-watchdog.js';

/** The line as the watchdog sees it, where the ping is a frame of the protocol. */
export type GraphqlPinger = KeepaliveSocket & {
    /** A pong frame was read. */
    pong: () => void;
};

/** A ping that goes out as `ping` writes it, and the pong that answers it. */
export function graphqlPinger(ping: () => void, received: () => number): GraphqlPinger {
    let answered: (() => void) | undefined;

    return {
        ping,
        on: (_event, listener) => {
            answered = listener;
        },
        off: () => {
            answered = undefined;
        },
        received,
        pong: () => {
            answered?.();
        },
    };
}
