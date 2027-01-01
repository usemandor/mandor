import type { WebSocket } from 'ws';

/**
 * Writes one frame. One the line went without is called back with an error, before the socket
 * says it closed: that is when `unsent` is called.
 */
export function writeFrame(socket: WebSocket, data: string | Uint8Array, unsent: () => void): void {
    socket.send(data, (error) => {
        if (error instanceof Error) {
            unsent();
        }
    });
}
