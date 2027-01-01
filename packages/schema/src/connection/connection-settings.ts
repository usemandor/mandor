import type { Connection } from './connection.js';
import { DEFAULT_GRAPHQL_OPTIONS, type GraphqlProtocolChoice } from './graphql-options.js';
import { DEFAULT_HANDSHAKE_OPTIONS } from './handshake-options.js';
import { DEFAULT_KEEPALIVE_OPTIONS } from './keepalive-options.js';
import { DEFAULT_MQTT_OPTIONS, type MqttOptions, type MqttVersionChoice } from './mqtt-options.js';
import { DEFAULT_RETRY_OPTIONS } from './retry-options.js';
import {
    DEFAULT_SOCKETIO_OPTIONS,
    type SocketIoEngineTransport,
    type SocketIoVersion,
} from './socketio-options.js';
import { DEFAULT_WEBSOCKET_OPTIONS } from './websocket-options.js';

/**
 * What each group of the connection's settings says once the defaults have filled what the
 * file left out. The defaults are the app's, set in its settings over the ones of the domain;
 * the modal and every open, the window's or not, read nothing else: one resolution.
 */

export type ResolvedWebsocket = {
    maximumMessageSizeKiB: number;
    subprotocols: string[];
    verifyCertificate: boolean;
};

export type ResolvedRetry = {
    attempts: number;
    enabled: boolean;
    initialWaitMs: number;
    maximumWaitMs: number;
    spread: number;
};

export type ResolvedKeepalive = {
    enabled: boolean;
    intervalMs: number;
    pongTimeoutMs: number;
};

/** How the handshake goes out: how long it waits for the server, and how its url is written. */
export type ResolvedHandshake = {
    timeoutMs: number;
    encodeUrl: boolean;
};

export type ResolvedSocketio = {
    version: SocketIoVersion;
    namespace: string;
    enginePath: string;
    engineTransport: SocketIoEngineTransport;
    ackTimeoutMs: number;
    maximumMessageSizeKiB: number;
    verifyCertificate: boolean;
};

/** What a GraphQL connection dials with beside its url; the saved schema is no dial setting. */
export type ResolvedGraphql = {
    ackTimeoutMs: number;
    connectionParams: string;
    protocol: GraphqlProtocolChoice;
};

/**
 * What a stream of server-sent events is read with. Both are the app's to default, and it sets
 * them where it sets the ones of a websocket: there is one pair of limits for a socket.
 */
export type ResolvedSse = {
    maximumMessageSizeKiB: number;
    verifyCertificate: boolean;
};

/** The MQTT settings with every default filled; what is not set stays absent. */
export type ResolvedMqtt = {
    cleanStart: boolean;
    clientId: string;
    keepaliveSeconds: number;
    maximumMessageSizeKiB: number;
    sessionExpirySeconds: number;
    verifyCertificate: boolean;
    version: MqttVersionChoice;
} & Pick<MqttOptions, 'alpn' | 'userProperties' | 'will'>;

/** The websocket settings that are the app's to default: how big a frame, how much trust. */
export type WebsocketDefaults = Pick<
    ResolvedWebsocket,
    'maximumMessageSizeKiB' | 'verifyCertificate'
>;

/** The Socket.IO settings that are the app's to default: ack wait, frame size, trust. */
export type SocketioDefaults = Pick<
    ResolvedSocketio,
    'ackTimeoutMs' | 'maximumMessageSizeKiB' | 'verifyCertificate'
>;

/**
 * What every connection dials with while it keeps nothing of its own. What names a place — a
 * namespace, an engine path, the subprotocols — is the connection's alone, and has no default
 * the app could set for all of them.
 */
export type ConnectionDefaults = {
    handshake: ResolvedHandshake;
    keepalive: ResolvedKeepalive;
    retry: ResolvedRetry;
    socketio: SocketioDefaults;
    websocket: WebsocketDefaults;
};

/** The defaults of the domain, until the app sets its own. */
export const FACTORY_CONNECTION_DEFAULTS: ConnectionDefaults = {
    handshake: { ...DEFAULT_HANDSHAKE_OPTIONS },
    keepalive: { ...DEFAULT_KEEPALIVE_OPTIONS },
    retry: { ...DEFAULT_RETRY_OPTIONS },
    socketio: {
        ackTimeoutMs: DEFAULT_SOCKETIO_OPTIONS.ackTimeoutMs,
        maximumMessageSizeKiB: DEFAULT_SOCKETIO_OPTIONS.maximumMessageSizeKiB,
        verifyCertificate: DEFAULT_SOCKETIO_OPTIONS.verifyCertificate,
    },
    websocket: {
        maximumMessageSizeKiB: DEFAULT_WEBSOCKET_OPTIONS.maximumMessageSizeKiB,
        verifyCertificate: DEFAULT_WEBSOCKET_OPTIONS.verifyCertificate,
    },
};

/** The websocket settings this connection dials with, defaults included. */
export function resolvedWebsocket(
    connection: Pick<Connection, 'websocket'>,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): ResolvedWebsocket {
    const saved = connection.websocket;

    return {
        maximumMessageSizeKiB:
            saved?.maximumMessageSizeKiB ?? defaults.websocket.maximumMessageSizeKiB,
        subprotocols: saved?.subprotocols ?? DEFAULT_WEBSOCKET_OPTIONS.subprotocols,
        verifyCertificate: saved?.verifyCertificate ?? defaults.websocket.verifyCertificate,
    };
}

/** The SSE settings this connection dials with, defaults included. */
export function resolvedSse(
    connection: Pick<Connection, 'sse'>,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): ResolvedSse {
    return fieldsOver<ResolvedSse>(connection.sse, {
        maximumMessageSizeKiB: defaults.websocket.maximumMessageSizeKiB,
        verifyCertificate: defaults.websocket.verifyCertificate,
    });
}

/** The MQTT settings this connection dials with; its limits default to the websocket's. */
export function resolvedMqtt(
    connection: Pick<Connection, 'mqtt'>,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): ResolvedMqtt {
    const { alpn, userProperties, will, ...saved } = connection.mqtt ?? {};

    const fallback: Omit<ResolvedMqtt, 'alpn' | 'userProperties' | 'will'> = {
        ...DEFAULT_MQTT_OPTIONS,
        maximumMessageSizeKiB: defaults.websocket.maximumMessageSizeKiB,
        verifyCertificate: defaults.websocket.verifyCertificate,
    };

    return {
        ...fieldsOver(saved, fallback),
        ...(alpn === undefined || alpn.length === 0 ? {} : { alpn }),
        ...(userProperties === undefined ? {} : { userProperties }),
        // A last will with no topic is a form left half filled: nothing is published for it.
        ...(will === undefined || will.topic === '' ? {} : { will }),
    };
}

/**
 * Each field of `fallback`, unless `saved` decided it. What was saved comes from disk: a field
 * kept empty, or one the group no longer has, falls away.
 */
function fieldsOver<V extends object>(
    saved: { [K in keyof V]?: V[K] | undefined } | undefined,
    fallback: V,
): V {
    const kept = Object.entries(saved ?? {}).filter(
        ([key, value]: [string, unknown]) =>
            Object.hasOwn(fallback, key) && value !== undefined && value !== null,
    );

    return { ...fallback, ...Object.fromEntries(kept) };
}

/** The policy this connection comes back by when the server hangs up, defaults included. */
export function resolvedRetry(
    connection: Pick<Connection, 'retry'>,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): ResolvedRetry {
    return fieldsOver(connection.retry, defaults.retry);
}

/** The wait this connection gives its handshake, defaults included. */
export function resolvedHandshake(
    connection: Pick<Connection, 'handshake'>,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): ResolvedHandshake {
    return fieldsOver(connection.handshake, defaults.handshake);
}

/** The beat this connection proves its liveness by, defaults included. */
export function resolvedKeepalive(
    connection: Pick<Connection, 'keepalive'>,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): ResolvedKeepalive {
    return fieldsOver(connection.keepalive, defaults.keepalive);
}

/** The Socket.IO settings this connection dials with, defaults included. Auth stays raw. */
export function resolvedSocketio(
    connection: Pick<Connection, 'socketio'>,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): ResolvedSocketio {
    const fallback: ResolvedSocketio = {
        version: DEFAULT_SOCKETIO_OPTIONS.version,
        namespace: DEFAULT_SOCKETIO_OPTIONS.namespace,
        enginePath: DEFAULT_SOCKETIO_OPTIONS.enginePath,
        engineTransport: DEFAULT_SOCKETIO_OPTIONS.engineTransport,
        ackTimeoutMs: defaults.socketio.ackTimeoutMs,
        maximumMessageSizeKiB: defaults.socketio.maximumMessageSizeKiB,
        verifyCertificate: defaults.socketio.verifyCertificate,
    };

    return fieldsOver(connection.socketio, fallback);
}

/** The GraphQL settings this connection dials with, defaults included. */
export function resolvedGraphql(connection: Pick<Connection, 'graphql'>): ResolvedGraphql {
    const fallback: ResolvedGraphql = {
        ackTimeoutMs: DEFAULT_GRAPHQL_OPTIONS.ackTimeoutMs,
        connectionParams: DEFAULT_GRAPHQL_OPTIONS.connectionParams,
        protocol: DEFAULT_GRAPHQL_OPTIONS.protocol,
    };

    return fieldsOver(connection.graphql, fallback);
}

/** The namespace a Socket.IO connection joins; a websocket joins none. */
export function namespaceOf(connection: Connection): string | undefined {
    if (connection.transport !== 'socketio') {
        return undefined;
    }

    return resolvedSocketio(connection).namespace;
}
