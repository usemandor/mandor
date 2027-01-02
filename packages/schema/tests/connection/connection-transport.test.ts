import { describe, expect, it } from 'vitest';

import { CONNECTION_TRANSPORTS, DEFAULT_CONNECTION_TRANSPORT } from '../../src/index.js';

describe('CONNECTION_TRANSPORTS', () => {
    it('offers websocket first, then socket.io, graphql, server-sent events, mqtt, stomp and grpc', () => {
        expect(CONNECTION_TRANSPORTS).toEqual([
            'websocket',
            'socketio',
            'graphql',
            'sse',
            'mqtt',
            'stomp',
            'grpc',
        ]);
    });

    it('starts every new connection as a websocket', () => {
        expect(DEFAULT_CONNECTION_TRANSPORT).toBe('websocket');
    });
});
