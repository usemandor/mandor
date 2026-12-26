import { describe, expect, it } from 'vitest';

import { HTTP_STATUS_PHRASES } from '../../src/response/http-status-phrases.js';

describe('the reason phrase of each status', () => {
    it.each([
        ['200', 'OK'],
        ['207', 'Multi-Status'],
        ['404', 'Not Found'],
        ['413', 'Payload Too Large'],
        ['422', 'Unprocessable Entity'],
        ['511', 'Network Authentication Required'],
    ])('%s is %s', (code, phrase) => {
        expect(HTTP_STATUS_PHRASES[code]).toBe(phrase);
    });

    it('names no range and no code outside HTTP', () => {
        expect([HTTP_STATUS_PHRASES['2XX'], HTTP_STATUS_PHRASES['418']]).toEqual([
            undefined,
            undefined,
        ]);
    });
});
