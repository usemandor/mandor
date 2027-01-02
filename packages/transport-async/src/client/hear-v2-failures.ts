import { SocketIoRefusedError } from './socketio-refused-error.js';

/** What of a v2 socket its failures are heard on. */
type Failing = {
    readonly connected: boolean;
    on: (event: string, listener: (said: unknown) => void) => unknown;
};

/**
 * Before it joins, every error of a v2 socket is a failed attempt: the engine hands over whatever
 * it said, often a bare string, and a server that turns the socket down from its namespace says it
 * as an `error` the client would sit on until its handshake ran out.
 */
export function hearV2Failures(socket: Failing, failed: (error: Error) => void): unknown {
    socket.on('error', (heard) => {
        if (!socket.connected) {
            failed(heard instanceof Error ? heard : new SocketIoRefusedError(heard));
        }
    });

    return socket.on('connect_error', (failure) => {
        failed(failure instanceof Error ? failure : new Error(String(failure)));
    });
}

/**
 * Once it joined, an `error` that is not an `Error` of this side is a packet the server wrote: one
 * more thing it sent, and no failure. Asked once per socket, or each one is heard twice.
 */
export function hearV2ServerErrors(
    socket: Failing,
    listeners: readonly ((event: string, data: unknown) => void)[],
): void {
    socket.on('error', (heard) => {
        if (socket.connected && !(heard instanceof Error)) {
            listeners.forEach((listener) => {
                listener('error', heard);
            });
        }
    });
}
