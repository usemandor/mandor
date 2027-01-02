import type { KeepaliveSettings } from '../client/keepalive-watchdog.js';
import type { ClientProxy, ClientTls } from '../client/client-network.js';
import type { EngineTransport } from '../client/socketio-dial.js';
import type { SocketIoVersion } from '../client/socketio-version.js';
import type { MessageDelivery } from '../client/message-delivery.js';
import type { Subscription } from '../client/subscriptions-channel.js';
import type { StompGreeting } from '../stomp/stomp-greeting.js';
import type { Acknowledgement, TransactionStep } from '../stomp/stomp-operations.js';
import type { GraphqlPayload, GraphqlProtocol } from '../graphql/graphql-protocol.js';
import type { GrpcDialSettings } from '../grpc/grpc-settings.js';
import type { MqttSettings } from '../mqtt/mqtt-settings.js';
import type { SocketTransport } from '../url/assert-socket-url.js';
import type { ReconnectPolicy } from './reconnect-policy.js';

/**
 * What opening a connection needs. Mirrors the `WsOpenRequest` of `@mandor/ipc` field for
 * field, so the host port accepts this manager without an adapter.
 */
export type OpenConnectionRequest = {
    connectionId: string;
    transport: SocketTransport;
    url: string;
    headers?: Record<string, string> | undefined;
    subprotocols?: string[] | undefined;
    maximumMessageSizeBytes?: number | undefined;
    verifyCertificate?: boolean | undefined;
    /** The namespace this connection joins; absent is the root one. */
    namespace?: string | undefined;
    /** Where the server mounts Engine.IO. */
    enginePath?: string | undefined;
    /** How the bytes travel underneath a Socket.IO connection. */
    engineTransport?: EngineTransport | undefined;
    /** The entries the Socket.IO handshake carries as its `auth`. */
    auth?: Record<string, string> | undefined;
    /** How this connection comes back when the server hangs up. Absent: the manager default. */
    reconnect?: ReconnectPolicy | undefined;
    keepalive?: KeepaliveSettings | undefined;
    /** How long the opening handshake may take. Absent: the package default. */
    handshakeTimeoutMs?: number | undefined;
    /** An authority and a client certificate beyond the system store. */
    tls?: ClientTls | undefined;
    /** The proxy the socket tunnels through. Absent goes direct. */
    proxy?: ClientProxy | undefined;
    /** The protocol a Socket.IO server speaks. Absent: v4, which v3 servers speak too. */
    socketioVersion?: SocketIoVersion | undefined;
    /** The protocol a GraphQL socket speaks. Absent or `auto`: both are offered, the server picks. */
    graphqlProtocol?: 'auto' | GraphqlProtocol | undefined;
    /** What the greeting of a GraphQL socket carries, already resolved. */
    connectionParams?: Record<string, unknown> | undefined;
    /**
     * How long a GraphQL server may take to acknowledge the greeting, ten seconds when absent;
     * and how long a broker may take to answer, the wait of the handshake when absent.
     */
    ackTimeoutMs?: number | undefined;
    /** What only a gRPC connection is opened with. */
    grpc?: GrpcDialSettings | undefined;
    /** What only an MQTT connection is opened with. */
    mqtt?: MqttSettings | undefined;
    /** What a broker is asked for as soon as it takes the connection. */
    subscriptions?: Subscription[] | undefined;
    /** What the CONNECT frame of a STOMP connection says, already resolved. */
    stomp?: StompGreeting | undefined;
    /**
     * This request as it would be made now, asked before each attempt to come back: a token may
     * have run out since. Absent: every attempt dials what the connection opened with.
     */
    renew?: ((signal: AbortSignal) => Promise<OpenConnectionRequest>) | undefined;
};

/** What a broker is asked to deliver on a connection. */
export type SubscribeRequest = Subscription & { connectionId: string };

export type UnsubscribeRequest = { connectionId: string; destination: string };

/** What the next line of a connection is to ask for: the subscription, or none of that name. */
export type RememberRequest = UnsubscribeRequest & { subscription?: Subscription | undefined };

/** The answer to a message a connection delivered. */
export type AcknowledgeRequest = Acknowledgement & { connectionId: string };

export type TransactionRequest = TransactionStep & { connectionId: string };

/**
 * Mirrors the `SocketSendRequest` of the host port field for field: the frame already
 * resolved, and the item it was sent from so the timeline can name it.
 */
export type SendConnectionRequest = {
    connectionId: string;
    /** Text, or the bytes of a binary message. */
    data: string | Uint8Array;
    origin?: string | undefined;
    /** The named event the frame is emitted to; required by the transports that speak names. */
    event?: string | undefined;
    /** The wait for an answer, resolved by the caller; absent is fire and forget. */
    expectAck?: { timeoutMs: number } | undefined;
    /** How a broker is to deliver it; `event` is the topic. The other transports ignore it. */
    delivery?: MessageDelivery | undefined;
    /** The caller read the frame against a schema and found it wanting. */
    schemaUnmet?: boolean | undefined;
    /** The caller could not read the frame against its schema: it says neither way. */
    schemaUnchecked?: boolean | undefined;
    /** The text is a JSON payload: a transport of typed arguments sends the value it spells. */
    json?: boolean | undefined;
};

/**
 * An operation to open on a GraphQL connection, the document already resolved. A silent one
 * answers its caller and leaves no trace on the timeline: the app asking, not the person.
 */
export type StartOperationRequest = {
    connectionId: string;
    /** The name the server knows the operation by, and the person will stop it with. */
    operationId: string;
    payload: GraphqlPayload;
    /** What the operation was sent from, when the caller named it. */
    origin?: string | undefined;
    silent?: boolean | undefined;
    /** How long a silent operation waits for its answer; the manager's own wait when absent. */
    timeoutMs?: number | undefined;
    /**
     * Whether a new socket asks for the operation again once the lost one is replaced. Only an
     * operation that can be asked twice without writing twice resumes, a subscription; absent, it
     * does not, and the one that was running is given up as lost. The caller that knows what the
     * operation does says so, here: `apps/async/src/main/ws/resolve-ws-operation.ts`.
     */
    resume?: boolean | undefined;
};

/** The operation to stop, by the name it was started with. */
export type StopOperationRequest = {
    connectionId: string;
    operationId: string;
};

/** Mirrors the `WsCloseRequest` of `@mandor/ipc` field for field. */
export type CloseConnectionRequest = {
    connectionId: string;
};

/** Mirrors the `WsRetryNowRequest` of `@mandor/ipc` field for field. */
export type RetryNowConnectionRequest = {
    connectionId: string;
};
