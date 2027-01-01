import type { Socket } from 'node:net';

import { assertUsableCertificate } from '../client/assert-usable-certificate.js';
import { cutUnlessHungUp } from '../client/cut-unless-hung-up.js';
import { CLOSE_ANSWER_MS, type WsClientOptions } from '../client/dial-options-of.js';
import { dialTcp, type TcpScheme } from '../client/tcp-dial.js';
import type { StompLine, StompLineEvents } from './stomp-line.js';

/** The ports the brokers listen on, plain and with TLS. */
const SCHEMES: Record<'stomp:' | 'stomps:', TcpScheme> = {
    'stomp:': { port: 61613, secure: false },
    'stomps:': { port: 61614, secure: true },
};

type Timer = ReturnType<typeof setTimeout>;

/**
 * STOMP over a bare socket, TLS or not. Its closes carry the codes a websocket gives the same
 * ends: 1000 when this side said goodbye, 1006 when the line went. A socket has no goodbye of
 * the server to tell one end of it from another.
 */
class TcpLine implements StompLine {
    private socket: Socket | undefined;
    private readonly attempt = new AbortController();
    /** Whether this side said goodbye before the socket went. */
    private farewell = false;
    /** Whether nothing is left to report: the close was told, or the line was disposed. */
    private done = false;
    private cut: Timer | undefined;

    constructor(
        url: URL,
        private readonly events: StompLineEvents,
        options: WsClientOptions,
    ) {
        assertUsableCertificate(url, options.tls);

        // Only these two schemes are given a bare socket.
        const scheme = SCHEMES[url.protocol as 'stomp:' | 'stomps:'];

        void dialTcp(url, scheme, options, this.attempt.signal).then(
            (socket) => {
                this.adopt(socket);
            },
            (error: unknown) => {
                this.tell(error as Error);
                this.finish();
            },
        );
    }

    write(bytes: Uint8Array, unsent?: () => void): void {
        if (this.socket?.writable !== true) {
            return;
        }

        this.socket.write(bytes, (error) => {
            if (error && !this.done) {
                unsent?.();
            }
        });
    }

    writable(): boolean {
        return this.socket?.writable === true;
    }

    received(): number {
        return this.socket?.bytesRead ?? 0;
    }

    close(): void {
        if (this.socket === undefined) {
            this.drop();

            return;
        }

        this.farewell = true;
        this.socket.end();
        clearTimeout(this.cut);
        this.cut = setTimeout(() => {
            this.socket?.destroy();
        }, CLOSE_ANSWER_MS);
    }

    drop(): void {
        this.attempt.abort();

        // With no socket yet there is no close to wait for.
        if (this.socket === undefined) {
            queueMicrotask(() => {
                this.finish();
            });
        }
    }

    /** What was last written leaves before the socket goes: ending it sends it first. */
    dispose(): void {
        const { socket } = this;

        this.done = true;
        clearTimeout(this.cut);

        if (socket?.writable !== true) {
            this.attempt.abort();

            return;
        }

        socket.end();
        cutUnlessHungUp(socket, () => {
            this.attempt.abort();
        });
    }

    private adopt(socket: Socket): void {
        this.socket = socket;
        socket.setNoDelay(true);
        socket.on('data', (chunk: Buffer) => {
            // A line that was disposed is still read until it goes, and tells nobody.
            if (!this.done) {
                this.events.onBytes(chunk);
            }
        });
        socket.on('error', (error) => {
            this.tell(error);
        });
        socket.on('close', () => {
            this.finish();
        });
        this.events.onOpen();
    }

    /** What the socket raised, unless this side is the one that cut it. */
    private tell(error: Error): void {
        if (!this.done && !this.attempt.signal.aborted) {
            this.events.onError(error);
        }
    }

    private finish(): void {
        if (this.done) {
            return;
        }

        this.done = true;
        clearTimeout(this.cut);
        this.events.onClose(this.farewell ? 1000 : 1006, '');
    }
}

export function tcpLine(url: URL, events: StompLineEvents, options: WsClientOptions): StompLine {
    return new TcpLine(url, events, options);
}
