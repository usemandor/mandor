import { describe, expect, it } from 'vitest';

import { headersOfRequest } from '../../../src/openapi/import/request-content-type.js';

const TRACE = { key: 'X-Trace', value: '1', enabled: true };

function said(type: string) {
    return { contentType: type, value: '', schema: undefined, required: false };
}

describe('the header rows of an imported request', () => {
    it('say a media type the kind of its body does not', () => {
        const body = { type: 'xml' as const, content: '' };

        expect(headersOfRequest([TRACE], body, said('text/xml'))).toEqual([
            TRACE,
            { key: 'Content-Type', value: 'text/xml', enabled: true },
        ]);
    });

    it.each(['application/xml', 'application/*+xml'])('say nothing more under %s', (type) => {
        const body = { type: 'xml' as const, content: '' };
        const declared = { key: 'content-type', value: '', enabled: false };

        expect(headersOfRequest([declared, TRACE], body, said(type))).toEqual([TRACE]);
    });
});
