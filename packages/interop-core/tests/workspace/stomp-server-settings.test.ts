import { describe, expect, it } from 'vitest';

import { stompServerOf } from '../../src/workspace/stomp-server-settings.js';

describe('what a server says of a STOMP connection', () => {
    it('says the version that is asked for', () => {
        expect(stompServerOf({ stomp: { version: '1.1' } })).toEqual({ protocolVersion: '1.1' });
    });

    it('says no version when it is negotiated', () => {
        expect(stompServerOf({})).toEqual({});
        expect(stompServerOf({ stomp: { version: 'negotiate' } })).toEqual({});
    });
});
