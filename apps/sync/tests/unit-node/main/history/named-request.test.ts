import { describe, expect, it } from 'vitest';

import { namedRequest } from '../../../../src/main/history/named-request.js';

const SECRETS = [['token', 'sk-live-1']] as const;

function sentWith(bytes: Uint8Array | undefined, type = 'text/plain') {
    const headers: [string, string][] = [['content-type', type]];

    return { method: 'POST', url: 'http://api.test/sk-live-1', headers, bytes };
}

describe('the request as the history keeps it', () => {
    it('names the value in the url and in the body', () => {
        const named = namedRequest(sentWith(new TextEncoder().encode('t=sk-live-1')), SECRETS);

        expect(named.url).toBe('http://api.test/{{token}}');
        expect(new TextDecoder().decode(named.bytes as Uint8Array)).toBe('t={{token}}');
    });

    it('reads a body in the charset it declares, and says the one it is written in', () => {
        const bytes = Buffer.from('sk-live-1', 'utf16le');
        const named = namedRequest(sentWith(bytes, 'text/plain; charset=utf-16le'), SECRETS);

        expect(new TextDecoder().decode(named.bytes as Uint8Array)).toBe('{{token}}');
        expect(named.headers).toEqual([['content-type', 'text/plain; charset=utf-8']]);
    });

    it('leaves a body with no text in it as it left', () => {
        const bytes = new Uint8Array([0xff, 0xfe, 0x00, 0xd8]);

        expect(namedRequest(sentWith(bytes), SECRETS).bytes).toBe(bytes);
    });

    it('is the request itself when the send used no secret', () => {
        const sent = sentWith(undefined);

        expect(namedRequest(sent, [])).toBe(sent);
    });
});
