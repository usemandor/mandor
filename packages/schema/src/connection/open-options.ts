import { resolvedMqtt, resolvedStomp } from './broker-settings.js';
import { resolvedGrpc } from './grpc-settings.js';
import type { Connection } from './connection.js';
import type { ConnectionTransport } from './connection-transport.js';

import {
    FACTORY_CONNECTION_DEFAULTS,
    resolvedHandshake,
    resolvedKeepalive,
    resolvedRetry,
    resolvedSocketio,
    resolvedSse,
    resolvedWebsocket,
    type ConnectionDefaults,
} from './connection-settings.js';

/** What opening a connection tells the socket besides the url and the headers it resolved. */
export type OpenSocketOptions = {
    handshakeTimeoutMs?: number;
    encodeUrl?: boolean;
    subprotocols?: string[];
    maximumMessageSizeBytes?: number;
    verifyCertificate?: boolean;
    reconnect?: { baseMs: number; ceilingMs: number; maxAttempts: number; spread: number };
    keepalive?: { intervalMs: number; pongTimeoutMs: number };
};

type TransportOptions = (
    connection: Connection,
    defaults: ConnectionDefaults,
) => Partial<OpenSocketOptions>;

/** The dial options each transport adds, keyed by the transport that owns them. */
const TRANSPORT_OPTIONS: Record<ConnectionTransport, TransportOptions> = {
    graphql: websocketOptionsOf,
    grpc: grpcOptionsOf,
    mqtt: mqttOptionsOf,
    socketio: socketioOptionsOf,
    sse: sseOptionsOf,
    stomp: stompOptionsOf,
    websocket: websocketOptionsOf,
};

/** The frame ceiling travels in KiB in the file and in bytes in the socket. */
const KIB = 1024;

/** A policy that spends no attempt: how retry-off dials. */
const NEVER: { baseMs: number; ceilingMs: number; maxAttempts: number; spread: number } = {
    baseMs: 0,
    ceilingMs: 0,
    maxAttempts: 0,
    spread: 0,
};

/**
 * What this connection dials with: what it saved, filled up to the defaults of the app.
 * Absent never reaches the socket — the defaults are decided once, here, and never twice.
 */
export function openOptionsOf(
    connection: Connection,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): OpenSocketOptions {
    const retry = resolvedRetry(connection, defaults);
    const keepalive = resolvedKeepalive(connection, defaults);
    const { timeoutMs, encodeUrl } = resolvedHandshake(connection, defaults);

    return {
        ...TRANSPORT_OPTIONS[connection.transport](connection, defaults),
        handshakeTimeoutMs: timeoutMs,
        encodeUrl,
        reconnect: retry.enabled
            ? {
                  baseMs: retry.initialWaitMs,
                  ceilingMs: retry.maximumWaitMs,
                  maxAttempts: retry.attempts,
                  spread: retry.spread,
              }
            : NEVER,
        ...(keepalive.enabled
            ? {
                  keepalive: {
                      intervalMs: keepalive.intervalMs,
                      pongTimeoutMs: keepalive.pongTimeoutMs,
                  },
              }
            : {}),
    };
}

/**
 * Only the ceiling of a frame and the certificate check ride the socket for Socket.IO: the rest
 * of its group travels with the open itself.
 */
function socketioOptionsOf(
    connection: Connection,
    defaults: ConnectionDefaults,
): Partial<OpenSocketOptions> {
    const { maximumMessageSizeKiB, verifyCertificate } = resolvedSocketio(connection, defaults);

    return { maximumMessageSizeBytes: maximumMessageSizeKiB * KIB, verifyCertificate };
}

function grpcOptionsOf(
    connection: Connection,
    defaults: ConnectionDefaults,
): Partial<OpenSocketOptions> {
    const { maximumMessageSizeKiB, verifyCertificate } = resolvedGrpc(connection, defaults);

    return { maximumMessageSizeBytes: maximumMessageSizeKiB * KIB, verifyCertificate };
}

function mqttOptionsOf(
    connection: Connection,
    defaults: ConnectionDefaults,
): Partial<OpenSocketOptions> {
    const { maximumMessageSizeKiB, verifyCertificate } = resolvedMqtt(connection, defaults);

    return { maximumMessageSizeBytes: maximumMessageSizeKiB * KIB, verifyCertificate };
}

function sseOptionsOf(
    connection: Connection,
    defaults: ConnectionDefaults,
): Partial<OpenSocketOptions> {
    const { maximumMessageSizeKiB, verifyCertificate } = resolvedSse(connection, defaults);

    return { maximumMessageSizeBytes: maximumMessageSizeKiB * KIB, verifyCertificate };
}

function stompOptionsOf(
    connection: Connection,
    defaults: ConnectionDefaults,
): Partial<OpenSocketOptions> {
    const { maximumMessageSizeKiB, verifyCertificate } = resolvedStomp(connection, defaults);

    return { maximumMessageSizeBytes: maximumMessageSizeKiB * KIB, verifyCertificate };
}

function websocketOptionsOf(
    connection: Connection,
    defaults: ConnectionDefaults,
): Partial<OpenSocketOptions> {
    const { maximumMessageSizeKiB, subprotocols, verifyCertificate } = resolvedWebsocket(
        connection,
        defaults,
    );

    return {
        maximumMessageSizeBytes: maximumMessageSizeKiB * KIB,
        ...(subprotocols.length === 0 ? {} : { subprotocols: [...subprotocols] }),
        verifyCertificate,
    };
}
