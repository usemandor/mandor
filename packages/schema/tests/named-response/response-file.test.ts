import { describe, expect, it } from 'vitest';

import { parseResponseFile } from '../../src/named-response/response-file.js';

describe('the file of a shared response', () => {
    it('holds what an example answers, and keeps no key of its own', () => {
        const file = { status: '404', contentType: 'application/json', body: '{}', otro: 1 };

        expect(parseResponseFile(file)).toEqual({
            status: '404',
            contentType: 'application/json',
            body: '{}',
        });
    });

    it('reads one that says nothing as an empty 200', () => {
        const empty = { status: '200', contentType: '', body: '' };

        expect(parseResponseFile({})).toEqual(empty);
        expect(parseResponseFile(null)).toEqual(empty);
    });

    it('refuses a body that is not text', () => {
        expect(() => parseResponseFile({ body: { code: 1 } })).toThrow();
    });
});
