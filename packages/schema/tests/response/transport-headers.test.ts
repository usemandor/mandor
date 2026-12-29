import { describe, expect, it } from 'vitest';

import { isTransportHeader } from '../../src/response/transport-headers.js';

describe('the headers that only tell how an answer travelled', () => {
    it('are told by their name, whatever its case', () => {
        expect(isTransportHeader('Keep-Alive')).toBe(true);
        expect(isTransportHeader('transfer-encoding')).toBe(true);
        expect(isTransportHeader('Content-Type')).toBe(false);
        expect(isTransportHeader('X-Total')).toBe(false);
    });
});
