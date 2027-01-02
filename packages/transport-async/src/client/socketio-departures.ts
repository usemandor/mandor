import { CLOSE_ANSWER_MS } from './dial-options-of.js';
import type { PacketTrail } from './packet-trail.js';

/** The two ways a socket is left: now, or once what it was given has left. */
export type Departures = {
    disconnect: () => unknown;
    /**
     * Disconnects once what was emitted has left, as a websocket closes behind what it was
     * given; what has not by the time a close is waited for is lost, and said so.
     */
    leave: () => void;
};

export function departuresOf(trail: PacketTrail, disconnect: () => unknown): Departures {
    return {
        disconnect: () => {
            trail.stop();

            return disconnect();
        },
        leave: () => {
            trail.settle(CLOSE_ANSWER_MS, disconnect);
        },
    };
}
