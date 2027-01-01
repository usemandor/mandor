import { describe, expect, it } from 'vitest';

import { breachOf, tooLargeError } from '../../src/client/socketio-breach.js';

describe('why a Socket.IO socket ended', () => {
    it('is said for a packet it cannot read and for an event past the limit', () => {
        const tooLarge = tooLargeError(20, 10);

        expect(breachOf('parse error', undefined)).toMatchObject({ code: 'parser error' });
        expect(breachOf('transport error', tooLarge)).toBe(tooLarge);
        expect(tooLarge).toMatchObject({ code: 'WS_ERR_UNSUPPORTED_MESSAGE_LENGTH' });
    });

    it('is not said of a line that just went', () => {
        expect(breachOf('transport close', undefined)).toBeUndefined();
        expect(breachOf('transport error', new Error('read ECONNRESET'))).toBeUndefined();
    });
});
