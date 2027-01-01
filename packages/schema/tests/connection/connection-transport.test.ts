import { describe, expect, it } from 'vitest';

import { CONNECTION_TRANSPORTS, DEFAULT_CONNECTION_TRANSPORT } from '../../src/index.js';

describe('CONNECTION_TRANSPORTS', () => {
    it('offers websocket first, then socket.io, graphql, server-sent events, mqtt and stomp, closed', () => {
        expect(CONNECTION_TRANSPORTS).toEqual([
            'websocket',
            'socketio',
            'graphql',
            'sse',
            'mqtt',
            'stomp',
        ]);
    });

    it('starts every new connection as a websocket', () => {
        expect(DEFAULT_CONNECTION_TRANSPORT).toBe('websocket');
    });
});
