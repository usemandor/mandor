import { describe, expect, it } from 'vitest';

import { isTransmissionHeader } from '../../src/format/transmission-headers.js';

describe('a header of one transmission', () => {
    it.each(['Date', 'CONNECTION', 'keep-alive', 'Transfer-Encoding', 'Content-Length'])(
        'is %s, however it is written',
        (name) => {
            expect(isTransmissionHeader(name)).toBe(true);
        },
    );

    it.each(['Content-Type', 'ETag', 'Location', 'Retry-After'])('is not %s', (name) => {
        expect(isTransmissionHeader(name)).toBe(false);
    });
});
