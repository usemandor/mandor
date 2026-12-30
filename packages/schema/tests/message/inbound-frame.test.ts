import { describe, expect, it } from 'vitest';

import { eventNameOf, isParsablePayload } from '../../src/message/inbound-frame.js';

describe('the name a frame carries', () => {
    it('reads the event field of a json object', () => {
        expect(eventNameOf('{"event":"DeviceLogin","data":{}}')).toBe('DeviceLogin');
    });

    it('answers nothing for a frame that names no event', () => {
        expect(eventNameOf('{"data":{}}')).toBeNull();
        expect(eventNameOf('{"event":42}')).toBeNull();
        expect(eventNameOf('{"event":""}')).toBeNull();
        expect(eventNameOf('hola')).toBeNull();
        expect(eventNameOf('[1,2]')).toBeNull();
        expect(eventNameOf('{"event":"x')).toBeNull();
        expect(eventNameOf('')).toBeNull();
    });

    it('refuses to parse a frame past the size a row name is worth', () => {
        const big = `{"event":"x","pad":"${'a'.repeat(80 * 1024)}"}`;

        expect(eventNameOf(big)).toBeNull();
    });
});

describe('the payloads a row reads', () => {
    it('reads a json object', () => {
        expect(isParsablePayload('{"event":"x"}')).toBe(true);
    });

    it('leaves alone what is not an object or is empty', () => {
        expect(isParsablePayload('')).toBe(false);
        expect(isParsablePayload('[1]')).toBe(false);
        expect(isParsablePayload('hola')).toBe(false);
    });

    it('weighs a payload past the limit instead of parsing it', () => {
        expect(isParsablePayload(`{"pad":"${'a'.repeat(64 * 1024)}"}`)).toBe(false);
    });

    it('names a frame of any size for a caller that can wait for it', () => {
        const big = `{"event":"big","pad":"${'a'.repeat(64 * 1024)}"}`;

        expect(eventNameOf(big, Number.POSITIVE_INFINITY)).toBe('big');
    });
});
