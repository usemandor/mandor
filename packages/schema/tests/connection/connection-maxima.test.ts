import { describe, expect, it } from 'vitest';

import { CONNECTION_MAXIMA } from '../../src/connection/connection-maxima.js';
import { graphqlOptionsSchema } from '../../src/connection/graphql-options.js';
import { grpcOptionsSchema } from '../../src/connection/grpc-options.js';
import { handshakeOptionsSchema } from '../../src/connection/handshake-options.js';
import { keepaliveOptionsSchema } from '../../src/connection/keepalive-options.js';
import { mqttOptionsSchema } from '../../src/connection/mqtt-options.js';
import { stompOptionsSchema } from '../../src/connection/stomp-options.js';
import { retryOptionsSchema } from '../../src/connection/retry-options.js';
import { socketIoOptionsSchema } from '../../src/connection/socketio-options.js';
import { sseOptionsSchema } from '../../src/connection/sse-options.js';
import { websocketOptionsSchema } from '../../src/connection/websocket-options.js';

const SCHEMAS = {
    graphql: graphqlOptionsSchema,
    grpc: grpcOptionsSchema,
    handshake: handshakeOptionsSchema,
    keepalive: keepaliveOptionsSchema,
    mqtt: mqttOptionsSchema,
    stomp: stompOptionsSchema,
    retry: retryOptionsSchema,
    socketio: socketIoOptionsSchema,
    sse: sseOptionsSchema,
    websocket: websocketOptionsSchema,
};

const CASES = Object.entries(CONNECTION_MAXIMA).flatMap(([group, maxima]) =>
    Object.entries(maxima).map(([key, maximum]) => ({
        group: group as keyof typeof SCHEMAS,
        key,
        maximum,
    })),
);

describe('the ceilings of a connection', () => {
    it.each(CASES)('$group.$key takes its ceiling and nothing past it', (ceiling) => {
        const schema = SCHEMAS[ceiling.group];

        expect(schema.safeParse({ [ceiling.key]: ceiling.maximum }).success).toBe(true);
        expect(schema.safeParse({ [ceiling.key]: ceiling.maximum + 1 }).success).toBe(false);
    });
});
