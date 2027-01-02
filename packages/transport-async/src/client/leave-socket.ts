import { cutUnlessHungUp } from './cut-unless-hung-up.js';
import type { WsClientState } from './ws-client-state.js';

/** The close code of RFC 6455 for an end that is going away, as an app that closes is. */
const GOING_AWAY = 1001;

/** The states whose socket still holds a line to cut. */
const HELD: ReadonlySet<WsClientState> = new Set(['connecting', 'open', 'closing']);

/** What of a socket leaving it uses. */
type Socket = {
    on: (event: 'error', listener: () => void) => unknown;
    once: (event: 'close', listener: () => void) => unknown;
    close: (code: number) => void;
    terminate: () => void;
};

export type LeavingSocket = {
    /** What the client read itself as when it let go. */
    state: WsClientState;
    /** Whether a frame written now reaches the socket: only then is there a goodbye to say. */
    writable: boolean;
    /** Ends the tunnel to a proxy of an attempt still in flight. */
    attempt: AbortController | undefined;
};

/**
 * Lets go of a socket whose listeners are already gone. An open one says it is going away, with a
 * frame written before this returns, so it is gone even if the process ends next; any other is
 * cut where it is.
 */
export function leaveSocket(socket: Socket, { state, writable, attempt }: LeavingSocket): void {
    // Cutting an attempt in flight answers with an error event; without a listener that error
    // would crash the process during teardown.
    socket.on('error', () => undefined);

    if (writable) {
        cutUnlessHungUp(socket, () => {
            socket.terminate();
        });
        socket.close(GOING_AWAY);

        return;
    }

    if (state === 'connecting') {
        attempt?.abort();
    }

    if (HELD.has(state)) {
        socket.terminate();
    }
}
