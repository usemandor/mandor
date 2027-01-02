import type { EventEmitter } from 'node:events';
import type { IncomingMessage } from 'node:http';
import type { Socket } from 'node:net';

/** What is read of the request to a proxy. */
type WiredRequest = EventEmitter & { method: string };

/**
 * What it took to reach the server: the sockets dialled and what a proxy answered. Every call on a
 * connection shares it.
 */
export class DialRecord {
    proxyStatus: number | undefined;
    /** Why no answer came from the proxy, in the words of Node. */
    proxyError: string | undefined;
    /** Whether any socket got connected. */
    connected = false;
    private readonly sockets: Socket[] = [];
    private sealed = false;

    addSocket(socket: Socket): void {
        if (this.sealed) {
            return;
        }

        this.sockets.push(socket);
        socket.once('connect', () => {
            this.connected = true;
        });
    }

    addProxyRequest(request: WiredRequest): void {
        if (!this.sealed && request.method === 'CONNECT') {
            request.once('connect', (response: IncomingMessage) => {
                this.proxyStatus = response.statusCode;
            });
            request.once('error', (error: Error) => {
                this.proxyError = error.message;
            });
        }
    }

    /**
     * The dialling is over. What is opened from then on, even from a callback of this connection,
     * is not its own, and hanging up must not take it along.
     */
    seal(): void {
        this.sealed = true;
    }

    destroy(): void {
        for (const socket of this.sockets) {
            socket.destroy();
        }
    }

    /** Resolves once every socket is gone, destroying those still there after the grace. */
    async hungUp(graceMs: number): Promise<void> {
        const open = this.sockets.filter((socket) => !socket.closed);
        const gone = open.map(
            (socket) =>
                new Promise<void>((resolve) => {
                    socket.once('close', () => {
                        resolve();
                    });
                }),
        );
        const timer = setTimeout(() => {
            this.destroy();
        }, graceMs);

        await Promise.all(gone);
        clearTimeout(timer);
    }
}
