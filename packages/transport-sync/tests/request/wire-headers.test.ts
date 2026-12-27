import { describe, expect, it } from 'vitest';

import { headersOnWire } from '../../src/request/wire-headers.js';

const BODY = Buffer.from('hola');

describe('the lines of a request as they leave', () => {
    it('leaves out the ones the client writes on its own, whatever their case', () => {
        const headers = headersOnWire(
            [
                ['EXPECT', '100-continue'],
                ['keep-alive', 'timeout=5'],
                ['Transfer-Encoding', 'chunked'],
                ['Upgrade', 'h2c'],
                ['Connection', 'close'],
            ],
            BODY,
        );

        expect(headers).toEqual([['Connection', 'close']]);
    });

    it('says the length of the body where a length was written, once', () => {
        const headers = headersOnWire(
            [
                ['Content-Length', '9'],
                ['content-length', ''],
            ],
            BODY,
        );

        expect(headers).toEqual([['Content-Length', '4']]);
    });

    it('carries no length without a body', () => {
        expect(headersOnWire([['Content-Length', '0']], undefined)).toEqual([]);
    });

    it('keeps over HTTP/2 the one `te` it has', () => {
        expect(headersOnWire([['TE', 'trailers']], BODY, '2')).toEqual([['TE', 'trailers']]);
        expect(headersOnWire([['TE', 'gzip']], BODY, '2')).toEqual([]);
        expect(headersOnWire([['TE', 'gzip']], BODY)).toEqual([['TE', 'gzip']]);
    });
});
