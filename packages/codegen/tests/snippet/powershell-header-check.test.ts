import { describe, expect, it } from 'vitest';

import { passesPowershellCheck } from '../../src/snippet/powershell-header-check.js';
import { powershellCommandOf } from '../../src/snippet/powershell-command.js';
import type { SnippetRequest } from '../../src/snippet/snippet-request.js';

const get: SnippetRequest = {
    method: 'GET',
    url: 'https://h.example.test/s',
    headers: [],
    body: { type: 'none' },
};

const CLEAN: [string, string][] = [
    ['Accept', '*/*'],
    ['Accept', 'text/html, application/xml;q=0.9, */*;q=0.8'],
    ['Accept-Encoding', 'gzip, deflate, br'],
    ['Accept-Language', 'es-PE,es;q=0.9'],
    ['Authorization', 'Bearer x'],
    ['authorization', 'Basic dXNlcjpwYXNz'],
    ['Proxy-Authorization', 'Basic dXNlcg=='],
    ['Cache-Control', 'no-cache'],
    ['Content-Type', 'application/json; charset=utf-8'],
    ['User-Agent', 'Mandor/1.0'],
    ['Cookie', 'a=1; b=2'],
    ['X-Anything', '((( "'],
];

const DOUBTFUL: [string, string][] = [
    ['Accept', 'todo'],
    ['Authorization', 'abc/=='],
    ['User-Agent', 'mi app (x; y'],
    ['Content-Type', 'nada'],
    ['If-None-Match', '"a"'],
    ['Date', 'hoy'],
    ['Host', 'a.test'],
    ['Expires', 'x'],
    ['mal nombre', 'v'],
    ['X-Lines', 'a\r\nb'],
    ['Cookie', ''],
];

describe('what PowerShell is sure to send with its header check on', () => {
    it.each(CLEAN)('takes %s: %s', (name, value) => {
        expect(passesPowershellCheck([name, value])).toBe(true);
    });

    it.each(DOUBTFUL)('is not sure of %s: %s', (name, value) => {
        expect(passesPowershellCheck([name, value])).toBe(false);
    });

    /** Windows PowerShell 5.1 has no such flag: a plain request must not carry it. */
    it('skips the check only when a header or the type of the body needs it', () => {
        const odd = powershellCommandOf({ ...get, headers: [['Authorization', 'abc/==']] });
        const type = powershellCommandOf({
            ...get,
            method: 'POST',
            body: { type: 'text', contentType: 'nada', text: 'x' },
        });
        const pairs = powershellCommandOf({
            ...get,
            method: 'POST',
            headers: [['Content-Type', 'nada']],
            body: { type: 'urlencoded', fields: [['a', '1']] },
        });
        const plain = powershellCommandOf({ ...get, headers: [['Authorization', 'Bearer x']] });

        expect(odd).toContain(' -SkipHeaderValidation');
        expect(type).toContain(' -SkipHeaderValidation');
        expect(pairs).toContain(' -SkipHeaderValidation');
        expect(plain).not.toContain('SkipHeaderValidation');
    });
});
