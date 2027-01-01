import { describe, expect, it } from 'vitest';

import { connectedNotice } from '../../src/mqtt/mqtt-connected-notice.js';

describe('what an accepted CONNACK settled', () => {
    it('prefers the name the broker gave, and says none when there is none', () => {
        const terms = { keepalive: 60, serverProperties: undefined };
        const named = { ...terms, serverProperties: { assignedClientIdentifier: 'auto-7' } };

        expect(connectedNotice(named, '', false)).toMatchObject({ clientId: 'auto-7' });
        expect(connectedNotice(terms, 'desk', true)).toEqual({
            kind: 'connected',
            clientId: 'desk',
            sessionPresent: true,
            keepaliveSeconds: 60,
        });
        expect(connectedNotice(terms, undefined, false)).not.toHaveProperty('clientId');
    });
});
