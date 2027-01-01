import { MessageType } from 'graphql-ws/client';

import type { AsyncClient, AsyncClientEvents, OperationsChannel } from '../client/async-client.js';
import type { WsClientOptions } from '../client/dial-options-of.js';
import { KeepaliveExpiredError } from '../client/keepalive-expired-error.js';
import { startKeepalive, type KeepaliveSettings } from '../client/keepalive-watchdog.js';
import type { WsClientState } from '../client/ws-client-state.js';
import type { WsMessage } from '../client/ws-message.js';
import { offerOf } from '../client/offered-subprotocols.js';
import { WsClient } from '../client/ws-client.js';
import { ACK_TIMEOUT_CLOSE, reportedClose } from './ack-timeout-close.js';
import {
    graphqlFrameText,
    OFFERS,
    readFrame,
    speechOf,
    type GraphqlEvent,
    type GraphqlFrameKind,
    type GraphqlProtocol,
} from './graphql-protocol.js';
import { graphqlPinger, type GraphqlPinger } from './graphql-pinger.js';
import { GraphqlRefusedError } from './graphql-refused-error.js';

/** How long the server may take to acknowledge the greeting before the socket is closed. */
const DEFAULT_ACK_TIMEOUT_MS = 10_000;

type Timer = ReturnType<typeof setTimeout>;

export type GraphqlClientOptions = WsClientOptions & {
    /** The protocol to speak; `auto`, or absent, offers both and uses the one the server picks. */
    protocol?: 'auto' | GraphqlProtocol | undefined;
    /** What the greeting carries, already resolved. */
    connectionParams?: Record<string, unknown> | undefined;
    ackTimeoutMs?: number | undefined;
};

/**
 * A GraphQL socket: a websocket that greets the server, waits for it to acknowledge, and only
 * then reports itself open — so an open socket is one the server accepted. The websocket under
 * it keeps what a websocket keeps: TLS, proxy, headers and the handshake. The keepalive is the
 * websocket's own, except that where the protocol has a ping of its own the line is kept alive
 * with that: a ping the server answers with a pong. Operations are not its business: it writes
 * them when asked, and says what each frame read was.
 */
export class GraphqlClient implements AsyncClient {
    readonly operations: OperationsChannel = {
        start: (id, payload) => this.write(this.speech.start, id, payload),
        stop: (id) => (this.ws.writable ? this.write(this.speech.stop, id) : undefined),
    };

    private readonly ws: WsClient;
    private readonly keepalive: KeepaliveSettings | undefined;
    /** What a frame read sets going besides its answer, by its kind. */
    private readonly reactions: Partial<Record<GraphqlFrameKind, (event: GraphqlEvent) => void>> = {
        ack: () => {
            this.acknowledge();
        },
        'connection-error': ({ payload }) => {
            this.turnedDown(payload);
        },
        pong: () => {
            this.pinger?.pong();
        },
    };
    private current: WsClientState = 'idle';
    private speech = speechOf('');
    private ackTimer: Timer | undefined;
    private ackExpired = false;
    private stopKeepalive: (() => void) | undefined;
    private pinger: GraphqlPinger | undefined;

    constructor(
        url: string,
        private readonly events: AsyncClientEvents,
        private readonly options: GraphqlClientOptions = {},
    ) {
        const { keepalive, headers, ...dial } = options;

        this.keepalive = keepalive;
        this.ws = new WsClient(
            url,
            {
                onState: (state) => {
                    this.handleState(state);
                },
                onMessage: (message) => {
                    this.handleMessage(message);
                },
                onClose: (code, reason) => {
                    events.onClose(...reportedClose(this.ackExpired, code, reason));
                },
                onError: (error) => {
                    events.onError(error);
                },
            },
            // The protocol is what a GraphQL socket offers: one written as a header stays out.
            {
                ...dial,
                headers: offerOf(headers).headers,
                subprotocols: OFFERS[options.protocol ?? 'auto'],
            },
        );
    }

    get state(): WsClientState {
        return this.current;
    }

    open(): void {
        this.ws.open();
    }

    /** A frame written as it is: the caller wrote it whole, in the protocol it chose. */
    send(...frame: Parameters<WsClient['send']>): void {
        this.ws.send(...frame);
    }

    close(): void {
        const terminate = this.speech.terminate;

        if (this.current === 'open' && terminate !== undefined) {
            this.say('terminate', terminate);
        }

        this.ws.close();
    }

    dispose(): void {
        this.stopTimers();
        this.ws.dispose();
        this.current = 'closed';
    }

    private setState(state: WsClientState): void {
        this.current = state;
        this.events.onState(state);
    }

    /** The socket opening is the greeting's turn; the client opens when the server answers it. */
    private handleState(state: WsClientState): void {
        if (state === 'open') {
            this.greet();

            return;
        }

        this.stopTimers();
        this.setState(state);
    }

    private greet(): void {
        this.speech = speechOf(this.ws.protocol);
        this.say('init', MessageType.ConnectionInit, undefined, this.options.connectionParams);
        this.ackTimer = setTimeout(() => {
            this.ackExpired = true;
            this.ws.close(ACK_TIMEOUT_CLOSE.code, ACK_TIMEOUT_CLOSE.reason);
        }, this.options.ackTimeoutMs ?? DEFAULT_ACK_TIMEOUT_MS);
    }

    private handleMessage(message: WsMessage): void {
        if (message.kind !== 'text') {
            this.events.onMessage(message);

            return;
        }

        const event = readFrame(this.speech, message.data);

        this.events.onMessage(event === undefined ? message : { ...message, graphql: event });

        if (event !== undefined) {
            this.react(event);
        }
    }

    /** A ping is answered at once, with what it carried; an acknowledgement opens the socket. */
    private react(event: GraphqlEvent): void {
        const answer = this.speech.answers[event.kind];

        if (answer !== undefined) {
            this.say(answer.kind, answer.type, undefined, event.payload);
        }

        this.reactions[event.kind]?.(event);
    }

    /**
     * A greeting the server turned down ends the attempt at once, with its words. A server that
     * had already acknowledged it is past that: the frame only reaches the timeline.
     */
    private turnedDown(payload: unknown): void {
        if (this.current !== 'connecting') {
            return;
        }

        this.stopTimers();
        this.setState('error');
        this.events.onError(new GraphqlRefusedError(payload));
        this.ws.drop();
    }

    /** An acknowledgement opens a socket that waited for it; a socket already hanging up stays so. */
    private acknowledge(): void {
        if (this.current !== 'connecting') {
            return;
        }

        clearTimeout(this.ackTimer);
        this.ackTimer = undefined;
        this.keepAlive();
        this.setState('open');
    }

    /**
     * Keeps the line alive once the server accepted it: with the ping of the protocol when it has
     * one, and with the websocket's own where it has none, as the old protocol does not.
     */
    private keepAlive(): void {
        const { ping } = this.speech;

        if (this.keepalive === undefined) {
            return;
        }

        if (ping === undefined) {
            this.ws.beat(this.keepalive);

            return;
        }

        this.pinger = graphqlPinger(
            () => {
                this.say('ping', ping);
            },
            () => this.ws.received(),
        );
        this.stopKeepalive = startKeepalive(this.pinger, this.keepalive, () => {
            this.events.onError(new KeepaliveExpiredError());
            this.ws.drop();
        });
    }

    private stopTimers(): void {
        clearTimeout(this.ackTimer);
        this.stopKeepalive?.();
        this.ackTimer = undefined;
        this.stopKeepalive = undefined;
    }

    /** Writes a frame and answers its text; what the channel writes is reported by its caller. */
    private write(type: string, id?: string, payload?: unknown): string {
        const data = graphqlFrameText(type, id, payload);

        this.ws.send(data);

        return data;
    }

    /**
     * Writes a frame the client sends on its own account, and tells the timeline it left. A
     * socket that is already hanging up says nothing: a server's last ping can land after the
     * close was asked for, and a ping of the keepalive after the server asked it to go; written
     * from a timer, the refusal would have nobody to catch it.
     */
    private say(kind: GraphqlFrameKind, type: string, id?: string, payload?: unknown): void {
        if (!this.ws.writable) {
            return;
        }

        const data = this.write(type, id, payload);

        this.events.onSent?.({ data, graphql: { kind, operationId: id } });
    }
}
