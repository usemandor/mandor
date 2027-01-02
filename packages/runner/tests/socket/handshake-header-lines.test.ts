import { describe, expect, it } from 'vitest';

import { handshakeHeaderLinesOf } from '../../src/socket/handshake-header-lines.js';

const headers: [string, string][] = [['Authorization', 'Basic YW5hOnB3']];
const pair = { username: 'ana', password: 'pw' };

describe('the headers of the auth on a handshake', () => {
    it.each(['mqtt', 'stomp'] as const)(
        'leave out a pair the greeting of %s takes',
        (transport) => {
            expect(handshakeHeaderLinesOf(transport, { headers, pair })).toEqual([]);
            expect(handshakeHeaderLinesOf(transport, { headers })).toEqual(headers);
        },
    );

    it('stay on every other transport', () => {
        expect(handshakeHeaderLinesOf('websocket', { headers, pair })).toEqual(headers);
    });
});
