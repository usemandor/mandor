import type { HttpResponse } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { exchangeOf } from '../../src/collection/exchange-of.js';

function answer(redirects: HttpResponse['redirects']) {
    const value = {
        timings: {
            dnsMs: 1,
            connectMs: 1,
            tlsMs: 0,
            firstByteMs: 5,
            totalMs: 8.6,
            viaProxy: false,
        },
        redirects,
    };

    return { ok: true as const, value };
}

describe('what a step tells of the exchange with the server', () => {
    it('gives its time alone, in whole milliseconds, with no key for redirects there were none', () => {
        expect(exchangeOf(answer([]))).toEqual({ serverMs: 9 });
    });

    it('gives each redirect with the method it went on with, without the headers it dropped', () => {
        const hop = { status: 302, from: 'http://a.test/', to: 'http://b.test/', method: 'GET' };

        expect(exchangeOf(answer([{ ...hop, strippedHeaders: ['authorization'] }]))).toEqual({
            serverMs: 9,
            redirects: [hop],
        });
    });

    it('tells nothing of a request that got no answer', () => {
        const failed = {
            ok: false as const,
            error: { code: 'request-unreachable' as const, message: '' },
        };

        expect(exchangeOf(failed)).toEqual({});
    });
});
