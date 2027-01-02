import type { Resumption } from '@mandor/event-stream';
import type { GrpcChannel } from '@mandor/grpc';

import type { GraphqlEvent, GraphqlPayload } from '../graphql/graphql-protocol.js';
import type { MqttSessionMemory } from '../mqtt/mqtt-session-memory.js';
import type { StompOperations } from '../stomp/stomp-operations.js';
import type { BrokerNotice, MessageDelivery } from './message-delivery.js';
import type { SubscriptionsChannel } from './subscriptions-channel.js';
import type { WsClientState } from './ws-client-state.js';
import type { WsMessage } from './ws-message.js';

/**
 * What the host sees of a socket, whatever protocol speaks underneath: the four operations and
 * the four reports. Both implementations — the raw websocket one and the Socket.IO one — promise
 * exactly this, so everything above opens, sends, closes and disposes without asking which one
 * is live.
 */
export type AsyncClient = {
    readonly state: WsClientState;
    open(): void;
    send(data: string | Uint8Array, send?: AsyncClientSend): void;
    close(): void;
    dispose(): void;
    /**
     * Asks an open line whether its other end is still there, with what its protocol has; silence
     * drops it as any other drop. A transport with nothing to ask with has none.
     */
    check?(): void;
    /** What only a GraphQL socket has: the way to open and stop the operations it carries. */
    readonly operations?: OperationsChannel | undefined;
    /** What only an event stream has: where a new one takes over from this one. */
    readonly resumption?: Resumption | undefined;
    /** What only an MQTT client has: what its session keeps for the client that takes over. */
    readonly memory?: MqttSessionMemory | undefined;
    /** What only a connection to a broker has: what it is asked to deliver. */
    readonly subscriptions?: SubscriptionsChannel | undefined;
    /** What only a STOMP connection has: answers to messages and transactions. */
    readonly stomp?: StompOperations | undefined;
    /** What only a gRPC connection has: its open channel, for calls and reflection. */
    readonly grpc?: GrpcChannel | undefined;
    /** The id its request asked to go on from; only an event stream that took over has one. */
    readonly resumedAfter?: string | undefined;
    /** Whether its server was who disconnected it; only Socket.IO has a way to say so. */
    readonly closedByServer?: boolean | undefined;
};

/**
 * The operations of a GraphQL socket; each answers the frame it wrote, for the timeline. A start
 * the socket cannot take throws, for its caller to refuse; a stop it cannot take writes nothing
 * and answers nothing: the operation ends all the same, and a socket hanging up has no server
 * left to tell.
 */
export type OperationsChannel = {
    start(id: string, payload: GraphqlPayload): string;
    stop(id: string): string | undefined;
};

/** What one emission carries besides the payload. The transports without names ignore it. */
export type AsyncClientSend = {
    event?: string | undefined;
    /** The wait for an answer: the identifier that links it, and how long it may take. */
    ack?: { id: string; timeoutMs: number } | undefined;
    /** The payload is JSON text: a transport of typed arguments sends the value it spells. */
    json?: boolean | undefined;
    /** Called at most once, when the line went before the frame left; never after `dispose`. */
    unsent?: (() => void) | undefined;
    /** How a broker is to deliver it; the other transports ignore it. */
    delivery?: MessageDelivery | undefined;
};

/** The four reports a client makes, by whatever name its protocol calls them. */
export type AsyncClientEvents = {
    onState: (state: WsClientState) => void;
    onMessage: (message: WsMessage) => void;
    onClose: (code: number, reason: string) => void;
    onError: (error: Error) => void;
    /** A frame the client wrote on its own account — a greeting, a pong — for the timeline. */
    onSent?: ((frame: SentFrame) => void) | undefined;
    /** What a broker said of the connection, for the timeline. */
    onNotice?: ((notice: BrokerNotice) => void) | undefined;
};

/** A frame a GraphQL client wrote by itself: its text, and what it said. */
export type SentFrame = { data: string; graphql: GraphqlEvent };
