import { describe, expect, it } from 'vitest';

import { transportOfItem } from '../../src/workspace/transport-of-item.js';

describe('the transport that sends an item', () => {
    it.each([
        ['message', 'websocket'],
        ['socketio', 'socketio'],
        ['grpc-message', 'grpc'],
        ['grpc', undefined],
        ['operation', undefined],
        ['request', undefined],
    ])('of kind %s is %s', (kind, transport) => {
        expect(transportOfItem({ kind, name: 'avisar', tags: [], body: {} })).toBe(transport);
    });
});
