import type { Socket } from 'node:net';

import { WebSocket, type RawData } from 'ws';

import { DEFAULT_HANDSHAKE_TIMEOUT_MS } from './client-network.js';
import { dialOptionsOf, type WsClientOptions } from './dial-options-of.js';
import { beatenLine, startKeepalive, type KeepaliveSettings } from './keepalive-watchdog.js';
import { assertSendable } from './assert-sendable.js';
import { assertUsableCertificate } from './assert-usable-certificate.js';
import { hearRefusal } from './hear-refusal.js';
import { offerOf } from './offered-subprotocols.js';
import { assertSocketUrl } from '../url/assert-socket-url.js';
import { KeepaliveExpiredError } from './keepalive-expired-error.js';
import { WsClientError } from './ws-client-error.js';
import type { AsyncClientEvents, AsyncClientSend } from './async-client.js';
import { writeFrame } from './write-frame.js';
import type { WsClientState } from './ws-client-state.js';

/**
 * One socket: open, send, close, and a report of everything that happens. The client
 * decides no policy — reconnection and backoff belong to the manager. `dispose` is the
 * teardown that never answers back: listeners go first, so nothing fires after it.
 */
export class WsClient {
    private socket: WebSocket | undefined;
    /** The line under the socket, which counts what arrives before a message is whole. */
    private line: Socket | undefined;
    private current: WsClientState = 'idle';
    private stopKeepalive: (() => void) | undefined;
    /** Ends the tunnel to a proxy of the attempt in flight, which waits on it with no clock. */
    private attempt: AbortController | undefined;

    constructor(
        private readonly url: string,
        private readonly events: AsyncClientEvents,
        private readonly options: WsClientOptions = {},
    ) {}

    get state(): WsClientState {
        return this.current;
    }

    /** The subprotocol the server chose in the handshake; none before the socket exists. */
    get protocol(): string {
        return this.socket?.protocol ?? '';
    }

    open(): void {
        const url = assertSocketUrl('websocket', this.url);

        if (this.current !== 'idle') {
            throw new WsClientError('open', this.current);
        }

        this.setState('connecting');

        const attempt = new AbortController();

        this.attempt = attempt;

        const socket = this.dial(url, attempt.signal);

        // Pin the default explicitly: `asBuffer` relies on frames arriving as Buffer.
        socket.binaryType = 'nodebuffer';
        this.socket = socket;
        this.armDeadline(socket, attempt);

        socket.on('upgrade', (response) => {
            this.line = response.socket;
        });
        socket.on('open', () => {
            this.setState('open');
            this.startKeepalive(socket);
        });
        socket.on('message', (data: RawData, isBinary: boolean) => {
            this.handleMessage(data, isBinary);
        });
        socket.on('error', (error: Error) => {
            this.handleError(error);
        });
        socket.on('close', (code: number, reason: Buffer) => {
            this.handleClose(code, reason);
        });
    }

    /**
     * The socket of one attempt. `ws` refuses a header or a subprotocol by throwing, so what was
     * said connecting says here that it ended.
     */
    private dial(url: URL, signal: AbortSignal): WebSocket {
        const { headers, subprotocols } = offerOf(this.options.headers, this.options.subprotocols);

        try {
            assertSendable(headers, subprotocols);
            assertUsableCertificate(url, this.options.tls);

            const socket = new WebSocket(
                url,
                subprotocols,
                dialOptionsOf({ ...this.options, headers }, signal),
            );

            hearRefusal(socket);

            return socket;
        } catch (error) {
            this.setState('closed');
            throw error;
        }
    }

    /**
     * Whether a frame written now reaches the socket: open, and not already answering the closing
     * frame of the server underneath, which moves the socket a turn before this client says so.
     */
    get writable(): boolean {
        return this.current === 'open' && this.socket?.readyState === WebSocket.OPEN;
    }

    send(data: string | Uint8Array, send?: AsyncClientSend): void {
        const { current, socket } = this;

        if (current !== 'open' || socket === undefined) {
            throw new WsClientError('send', current);
        }

        // The closing frame of the server moves the socket to closing a turn before this client
        // says so, and `ws` drops without a word what is written to a socket in that state.
        if (socket.readyState !== WebSocket.OPEN) {
            throw new WsClientError('send', 'closing');
        }

        writeFrame(socket, data, () => {
            if (this.socket === socket) {
                send?.unsent?.();
            }
        });
    }

    close(code = 1000, reason = ''): void {
        if (this.current !== 'open' && this.current !== 'connecting') {
            return;
        }

        const wasOpen = this.current === 'open';

        this.setState('closing');

        // A graceful close needs an established socket; an attempt still in flight is aborted.
        if (wasOpen) {
            this.socket?.close(code, reason);

            return;
        }

        this.cancelAttempt();
    }

    /** The person cancelled: the error the abort raises is not a failure, and would show one. */
    private cancelAttempt(): void {
        this.socket?.removeAllListeners('error');
        this.socket?.on('error', () => undefined);
        this.attempt?.abort();
        this.socket?.terminate();
    }

    dispose(): void {
        this.stopBeating();
        this.socket?.removeAllListeners();

        const socket = this.socket;
        const connecting = this.current === 'connecting';

        this.socket = undefined;

        if (socket !== undefined) {
            // Terminating an attempt in flight answers with an error event; without a
            // listener that error would crash the process during teardown.
            socket.on('error', () => undefined);

            if (connecting) {
                this.attempt?.abort();
            }

            if (connecting || this.current === 'open' || this.current === 'closing') {
                socket.terminate();
            }
        }

        this.current = 'closed';
    }

    /**
     * The whole attempt answers to the handshake timeout, the tunnel to a proxy included: `ws`
     * starts its own clock only once the request holds a socket, and a proxy that never opens the
     * tunnel never hands one over. Past it, the attempt fails the way `ws` fails one of its own.
     */
    private armDeadline(socket: WebSocket, attempt: AbortController): void {
        const timer = setTimeout(() => {
            if (this.socket !== socket || this.current !== 'connecting') {
                return;
            }

            // The error the abort itself raises would hide why the attempt ended.
            socket.removeAllListeners('error');
            socket.on('error', () => undefined);
            this.handleError(new Error('Opening handshake has timed out'));
            attempt.abort();
            socket.terminate();
        }, this.options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS);

        socket.once('open', () => {
            clearTimeout(timer);
        });
        socket.once('close', () => {
            clearTimeout(timer);
        });
    }

    private setState(state: WsClientState): void {
        this.current = state;
        this.events.onState(state);
    }

    /**
     * Ends a line that stopped answering without waiting for a close handshake nobody will
     * finish: the socket goes the way a server hangup does, and what watches it sees a close.
     */
    drop(): void {
        this.socket?.terminate();
    }

    /**
     * Watches the line from now on with the given pace, for a client that learns only after the
     * socket opened that its protocol cannot ping by itself. Does nothing with no open socket.
     */
    beat(settings: KeepaliveSettings): void {
        if (this.current !== 'open' || this.socket === undefined) {
            return;
        }

        this.watch(this.socket, settings);
    }

    /** How many bytes the line has brought, those of a message still arriving included. */
    received(): number {
        return this.line?.bytesRead ?? 0;
    }

    private startKeepalive(socket: WebSocket): void {
        if (this.options.keepalive !== undefined) {
            this.watch(socket, this.options.keepalive);
        }
    }

    private watch(socket: WebSocket, settings: KeepaliveSettings): void {
        const line = beatenLine(socket, () => this.received());

        // A pong that overstayed its timeout is a dead line.
        this.stopKeepalive = startKeepalive(line, settings, () => {
            // The cause first: the close that follows is ours, and the manager reads it from here.
            this.events.onError(new KeepaliveExpiredError());
            this.drop();
        });
    }

    private stopBeating(): void {
        this.stopKeepalive?.();
        this.stopKeepalive = undefined;
    }

    private handleMessage(data: RawData, isBinary: boolean): void {
        if (isBinary || this.options.bytesOnly === true) {
            // Copy out of the Buffer: callers get plain bytes, not a view with a Node prototype.
            this.events.onMessage({ kind: 'binary', data: new Uint8Array(asBuffer(data)) });

            return;
        }

        this.events.onMessage({ kind: 'text', data: asBuffer(data).toString('utf8') });
    }

    private handleError(error: Error): void {
        this.setState('error');
        this.events.onError(error);
    }

    private handleClose(code: number, reason: Buffer): void {
        this.stopBeating();
        this.setState('closed');
        this.events.onClose(code, reason.toString());
    }
}

/** binaryType is pinned to nodebuffer, so ws always delivers a Buffer here. */
function asBuffer(data: RawData): Buffer {
    return data as Buffer;
}
