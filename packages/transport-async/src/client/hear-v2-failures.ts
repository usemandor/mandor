import { SocketIoRefusedError } from './socketio-refused-error.js';

/** What of a v2 socket its failures are heard on. */
type Failing = {
    readonly connected: boolean;
    on: (event: string, listener: (said: unknown) => void) => unknown;
};

/**
 * The failed attempts of a v2 socket, as errors: the engine hands over whatever it said, often a
 * bare string, and a server that turns the socket down from its namespace says it as an `error`
 * the client would sit on until its handshake ran out.
 */
export function hearV2Failures(socket: Failing, failed: (error: Error) => void): unknown {
    socket.on('error', (said) => {
        if (!socket.connected) {
            failed(said instanceof Error ? said : new SocketIoRefusedError(said));
        }
    });

    return socket.on('connect_error', (failure) => {
        failed(failure instanceof Error ? failure : new Error(String(failure)));
    });
}
