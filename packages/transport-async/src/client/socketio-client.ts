import { namespacedUrl } from '../url/namespaced-url.js';
import { DEFAULT_HANDSHAKE_TIMEOUT_MS } from './client-network.js';
import { assertSendable } from './assert-sendable.js';
import { assertUsableCertificate } from './assert-usable-certificate.js';
import { socketFailureReasonOf, type SocketFailureReason } from './socket-failure-reason.js';
import { emittedArguments } from './socketio-payload.js';
import { assertEventFree } from './socketio-reserved-events.js';
import { SocketIoSendError } from './socketio-send-error.js';
import type { AsyncClientEvents, AsyncClientSend } from './async-client.js';
import { dialSocketIo, type DialedSocket, type SocketIoDialOptions } from './socketio-dial.js';
import { argumentsOf, arrivedSizeOf, messageOf } from './socketio-message.js';
import { WsClientError } from './ws-client-error.js';
import type { WsClientState } from './ws-client-state.js';
import type { WsMessage } from './ws-message.js';
import { writtenNumberOf } from './written-numbers.js';

/** How an ending nobody asked for arrives on the timeline: the way a hangup would. */
const HANGUP_CLOSE_CODE = 1006;

/**
 * The protocol names its endings; the timeline knows close codes. A close we asked for is the
 * normal one, and every other ending is a hangup.
 */
const CLOSE_CODE_OF_REASON: ReadonlyMap<string, number> = new Map([['io client disconnect', 1000]]);

export type SocketIoClientOptions = SocketIoDialOptions & {
    /** The namespace this client joins; absent is the root one the url points at. */
    namespace?: string | undefined;
};

/**
 * One Socket.IO socket behind the port every client promises. The protocol's own reconnection
 * and its auto-connect are switched off on purpose: Mandor owns the retry policy and the moment
 * of dialling, so two policies would not agree on what the state means.
 */
export class SocketIoClient {
    private socket: DialedSocket | undefined;
    private current: WsClientState = 'idle';
    private deadline: ReturnType<typeof setTimeout> | undefined;

    constructor(
        private readonly url: string,
        private readonly events: AsyncClientEvents,
        private readonly options: SocketIoClientOptions = {},
    ) {}

    get state(): WsClientState {
        return this.current;
    }

    open(): void {
        if (this.current !== 'idle') {
            throw new WsClientError('open', this.current);
        }

        this.setState('connecting');

        const { namespace, ...dial } = this.options;

        this.assertDialable();

        const socket = dialSocketIo(namespacedUrl(this.url, namespace), dial);

        this.socket = socket;
        this.armDeadline(socket);

        socket.on('connect', () => {
            this.setState('open');
        });
        socket.on('disconnect', (reason: string, detail?: unknown) => {
            this.handleDisconnect(reason, detail);
        });
        socket.on('connect_error', (error: Error) => {
            // The engine only says its poll failed: why is what the agent of the polls kept.
            this.handleError(socket.redirected() ?? error);
        });
        // Every named event the server sends enters the same report; the reserved ones do not
        // pass through here — they have their own listeners above.
        socket.onAny((event: string | number, ...raw: unknown[]) => {
            const args = argumentsOf(raw);

            // The server may name an event with a number, which the client hands over as one.
            const named = writtenNumberOf(event) ?? String(event);

            this.report({ ...messageOf(args), event: named }, args);
        });

        socket.connect();
    }

    send(data: string | Uint8Array, send?: AsyncClientSend): void {
        const { socket } = this;

        if (this.current !== 'open' || socket === undefined) {
            throw new WsClientError('send', this.current);
        }

        // The protocol has no unnamed emission: an event with no name is a request nobody
        // asked for, refused here instead of sent as an empty one.
        if (send?.event === undefined || send.event === '') {
            throw new SocketIoSendError();
        }

        assertEventFree(this.options.version ?? 'v4', send.event);

        const { ack, event } = send;
        const args = emittedArguments(data, send);

        if (ack !== undefined) {
            args.push((...reply: unknown[]) => {
                this.report({ ...messageOf(reply), event, replyTo: ack.id }, reply);
            });
        }

        socket.follow(
            () => socket.emit(event, ...args),
            () => {
                if (this.socket === socket) {
                    send.unsent?.();
                }
            },
        );
    }

    /** A header or a certificate that cannot be used ends the attempt here, before any dial. */
    private assertDialable(): void {
        try {
            assertSendable(this.options.headers);
            assertUsableCertificate(this.url, this.options.tls);
        } catch (error) {
            this.setState('closed');
            throw error;
        }
    }

    close(): void {
        if (this.current !== 'open' && this.current !== 'connecting') {
            return;
        }

        const wasOpen = this.current === 'open';

        this.setState('closing');

        if (wasOpen) {
            this.socket?.disconnect();

            return;
        }

        // The protocol fires no ending for a socket that never joined, and whoever waits for one
        // would wait for ever: the attempt it just dropped ends here, the way an aborted
        // websocket attempt ends. Its request in flight goes with it, not at the clock of the
        // handshake.
        this.dropAttempt();
        this.setState('closed');
        this.events.onClose(HANGUP_CLOSE_CODE, '');
    }

    dispose(): void {
        const socket = this.socket;
        const joining = this.current === 'connecting';

        this.socket = undefined;
        this.stopDeadline();
        socket?.removeAllListeners();
        socket?.disconnect();

        if (joining) {
            socket?.abort();
        }

        this.current = 'closed';
    }

    /**
     * The join answers to the handshake timeout as a whole: the protocol's own clock stops once
     * the engine opens, and a namespace that never answers would hold the attempt for as long as
     * the server cares to. Past it, the attempt fails the way the engine fails one of its own.
     * Every end of the attempt stops the clock, so one that runs out always finds it joining.
     */
    private armDeadline(socket: DialedSocket): void {
        this.deadline = setTimeout(() => {
            this.dropAttempt();
            this.handleError(new Error('timeout'));
        }, this.options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS);

        socket.on('connect', () => {
            this.stopDeadline();
        });
        socket.on('connect_error', () => {
            this.stopDeadline();
        });
        socket.on('disconnect', () => {
            this.stopDeadline();
        });
    }

    private stopDeadline(): void {
        clearTimeout(this.deadline);
        this.deadline = undefined;
    }

    /**
     * Ends an attempt that has not opened, and silences it: what the protocol would still say of
     * it — a failed handshake after the end — is no news, and what is in flight is destroyed.
     */
    private dropAttempt(): void {
        const socket = this.socket;

        this.stopDeadline();
        socket?.removeAllListeners();
        socket?.disconnect();
        socket?.abort();
    }

    /**
     * Hands a frame over, unless it is past the limit of the connection: that one ends the socket
     * the way a websocket ends on a frame that big, whatever carried it. Polling has no frames to
     * stop it, and without this it would take any size.
     */
    private report(message: WsMessage, args: unknown[]): void {
        const limit = this.options.maximumPayloadBytes;
        const size = arrivedSizeOf(message, args);

        if (limit === undefined || size <= limit) {
            this.events.onMessage(message);

            return;
        }

        this.dispose();
        this.handleError(tooLargeError(size, limit));
    }

    private setState(state: WsClientState): void {
        this.current = state;
        this.events.onState(state);
    }

    private handleDisconnect(reason: string, detail: unknown): void {
        // The protocol says it twice of an attempt whose line broke before it joined: a failed
        // handshake and then an ending. It ended with the first, and a second would be retried too.
        if (this.current === 'closed') {
            return;
        }

        const breach = this.socket?.redirected() ?? breachOf(reason, detail);

        if (breach !== undefined) {
            this.setState('error');
            this.events.onError(breach);
        }

        this.setState('closed');
        this.events.onClose(CLOSE_CODE_OF_REASON.get(reason) ?? HANGUP_CLOSE_CODE, reason);
    }

    /**
     * Its own retries are off, so a failed handshake is the end of the attempt, and the protocol
     * fires nothing after it: without this ending, an open waits for ever and a retry that finds
     * the server down is the last one. It ends the way a websocket that could not open ends.
     */
    private handleError(error: Error): void {
        this.setState('error');
        this.events.onError(error);
        this.setState('closed');
        this.events.onClose(HANGUP_CLOSE_CODE, '');
    }
}

/** The endings of a live socket that say why: what the server sent ended it. */
const BREACHES: ReadonlySet<SocketFailureReason> = new Set(['too-large', 'protocol', 'foreign']);

/**
 * The error behind an ending of the protocol, when it says why: a frame past the limit or out of
 * the rules, which it hands over as the detail, or a packet it cannot read. Any other drop stays
 * a quiet close: the line went, and nothing else says why.
 */
function breachOf(reason: string, detail: unknown): Error | undefined {
    if (reason === 'parse error') {
        return Object.assign(new Error(reason), { code: 'parser error' });
    }

    if (detail instanceof Error && BREACHES.has(socketFailureReasonOf(detail))) {
        return detail;
    }

    return undefined;
}

/** The error `ws` raises for a frame past the limit, so the event that passes it ends the same way. */
function tooLargeError(size: number, limit: number): Error {
    return Object.assign(
        new Error(`Max payload size exceeded: ${String(size)} > ${String(limit)}`),
        { code: 'WS_ERR_UNSUPPORTED_MESSAGE_LENGTH' },
    );
}
