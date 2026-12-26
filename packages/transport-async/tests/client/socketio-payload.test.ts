import { describe, expect, it } from 'vitest';

import { emittedPayload } from '../../src/client/socketio-payload.js';

const JSON_EVENT = { event: 'order', json: true };

describe('what an emission puts on the wire', () => {
    it('is the text itself unless it was written as JSON', () => {
        expect(emittedPayload('{"a":1}', { event: 'order' })).toBe('{"a":1}');
        expect(emittedPayload('{broken', JSON_EVENT)).toBe('{broken');
    });

    /** A server that reads JSON must get the value, with every number as the person typed it. */
    it('spells the numbers of a JSON payload as they were typed', () => {
        const payload = emittedPayload('{"big":[9007199254740993,1.50,1e3],"small":2}', JSON_EVENT);

        expect(JSON.stringify(payload)).toBe('{"big":[9007199254740993,1.50,1e3],"small":2}');
    });
});
