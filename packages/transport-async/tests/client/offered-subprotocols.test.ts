import { describe, expect, it } from 'vitest';

import { offerOf } from '../../src/client/offered-subprotocols.js';

describe('the subprotocols a handshake offers', () => {
    it('takes them from their header, whatever its case, and leaves the other headers', () => {
        expect(offerOf({ 'sec-WEBSOCKET-protocol': 'chat, otro,', 'x-a': '1' })).toEqual({
            headers: { 'x-a': '1' },
            subprotocols: ['chat', 'otro'],
        });
    });

    it('offers each once, the ones of the connection first', () => {
        expect(offerOf({ 'Sec-WebSocket-Protocol': 'x, chat' }, ['chat', 'chat'])).toEqual({
            headers: {},
            subprotocols: ['chat', 'x'],
        });
    });

    it('adds no headers to a connection that has none', () => {
        expect(offerOf(undefined, ['a'])).toEqual({ headers: undefined, subprotocols: ['a'] });
    });
});
