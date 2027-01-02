/**
 * The most each number of a connection may say, by the group that holds it. The schemas refuse
 * more, and whatever writes one of these numbers reads its ceiling from here.
 */
export const CONNECTION_MAXIMA = {
    graphql: { ackTimeoutMs: 3_600_000 },
    grpc: {
        deadlineMs: 86_400_000,
        keepaliveMs: 86_400_000,
        maximumMessageSizeKiB: 262_144,
    },
    handshake: { timeoutMs: 600_000 },
    keepalive: { intervalMs: 86_400_000, pongTimeoutMs: 3_600_000 },
    mqtt: {
        keepaliveSeconds: 65_535,
        maximumMessageSizeKiB: 262_144,
        sessionExpirySeconds: 4_294_967_295,
    },
    retry: { attempts: 100, initialWaitMs: 3_600_000, maximumWaitMs: 86_400_000, spread: 1 },
    socketio: { ackTimeoutMs: 3_600_000, maximumMessageSizeKiB: 262_144 },
    sse: { maximumMessageSizeKiB: 262_144 },
    stomp: {
        heartbeatInMs: 3_600_000,
        heartbeatOutMs: 3_600_000,
        maximumMessageSizeKiB: 262_144,
    },
    websocket: { maximumMessageSizeKiB: 262_144 },
} as const;
