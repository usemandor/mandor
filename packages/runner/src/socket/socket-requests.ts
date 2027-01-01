import type { ConnectionTransport, GraphqlProtocolChoice, SocketIoVersion } from '@mandor/schema';

/** The certificate material of one dial, read from disk by main; the passphrase unsealed. */
type SocketTls = {
    ca?: string | undefined;
    cert?: string | undefined;
    key?: string | undefined;
    pfx?: Uint8Array | undefined;
    passphrase?: string | undefined;
};

export type SocketOpenRequest = {
    connectionId: string;
    transport: ConnectionTransport;
    url: string;
    headers?: Record<string, string> | undefined;
    subprotocols?: string[] | undefined;
    /** Largest inbound frame accepted, in bytes; a bigger one closes the connection. */
    maximumMessageSizeBytes?: number | undefined;
    /** Whether wss validates the server certificate. Absent means it does. */
    verifyCertificate?: boolean | undefined;
    /** How long the opening handshake may take. Absent: the transport default. */
    handshakeTimeoutMs?: number | undefined;
    /** An authority and a client certificate beyond the system store. */
    tls?: SocketTls | undefined;
    /** The proxy the socket tunnels through. Absent goes direct. */
    proxy?: { url: string } | undefined;
    /** The protocol a Socket.IO server speaks. Absent: v4. */
    socketioVersion?: SocketIoVersion | undefined;
    /** The namespace this connection joins; absent is the root one. */
    namespace?: string | undefined;
    /** Where the server mounts Engine.IO. */
    enginePath?: string | undefined;
    /** How the bytes travel underneath a Socket.IO connection. */
    engineTransport?: 'websocket-only' | 'polling-only' | 'polling-then-upgrade' | undefined;
    /** The entries the Socket.IO handshake carries as its `auth`. */
    auth?: Record<string, string> | undefined;
    /** The protocol a GraphQL server speaks. Absent: both are offered and the server picks. */
    graphqlProtocol?: GraphqlProtocolChoice | undefined;
    /** What the greeting of a GraphQL socket carries, already resolved. */
    connectionParams?: Record<string, unknown> | undefined;
    /** How long a GraphQL server may take to confirm the greeting. Absent: the transport default. */
    ackTimeoutMs?: number | undefined;
    /** How the connection comes back when the server hangs up. Absent: the transport default. */
    reconnect?:
        | { baseMs: number; ceilingMs: number; maxAttempts: number; spread?: number | undefined }
        | undefined;
    keepalive?: { intervalMs: number; pongTimeoutMs: number } | undefined;
    /**
     * This request as it would be made now, asked before each attempt to come back: a token may
     * have run out since. Absent: every attempt dials what the socket opened with.
     */
    renew?: ((signal: AbortSignal) => Promise<SocketOpenRequest>) | undefined;
};

/**
 * One frame on its way out, already resolved. The template stayed in main: what crosses to a
 * transport is text, or the bytes a binary message says, plus the collection item it came from so
 * the timeline can name it.
 */
export type SocketSendRequest = {
    connectionId: string;
    data: string | Uint8Array;
    origin?: string | undefined;
    event?: string | undefined;
    expectAck?: { timeoutMs: number } | undefined;
    schemaUnmet?: boolean | undefined;
    schemaUnchecked?: boolean | undefined;
    /** The text is a JSON payload: a transport of typed arguments sends the value it spells. */
    json?: boolean | undefined;
};

/** The JSON object an operation puts on the wire. */
type GraphqlPayload = {
    query: string;
    variables?: unknown;
    operationName?: string | undefined;
};

/**
 * One GraphQL operation on its way out, already resolved: the payload is the JSON object the
 * server takes, and the template it came from stayed in main.
 */
export type SocketStartOperation = {
    connectionId: string;
    operationId: string;
    payload: GraphqlPayload;
    /** The collection item it came from, so the timeline can name it. */
    origin?: string | undefined;
    /** A silent operation answers its caller and leaves no frame on the timeline. */
    silent?: boolean | undefined;
    /** Whether a new socket asks for it again; only a subscription does, never a write. */
    resume?: boolean | undefined;
};
