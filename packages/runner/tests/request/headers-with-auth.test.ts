import type { AuthParts } from '@mandor/vars';
import { describe, expect, it } from 'vitest';

import { headersWithAuth } from '../../src/request/headers-with-auth.js';

function auth(parts: Partial<AuthParts>): AuthParts {
    return { headers: [], query: [], cookies: [], subprotocols: [], ...parts };
}

describe('the headers of a request beside the ones of its auth', () => {
    it('keeps the header written by hand, whatever the case of the two', () => {
        const written: [string, string][] = [['authorization', 'mine']];
        const parts = auth({
            headers: [
                ['Authorization', 'theirs'],
                ['X-Key', 'k'],
            ],
        });

        expect(headersWithAuth(written, parts)).toEqual([
            ['authorization', 'mine'],
            ['X-Key', 'k'],
        ]);
    });

    it('leaves a lone cookie row as written, where it was', () => {
        const written: [string, string][] = [
            ['cookie', 'a=1'],
            ['Accept', '*/*'],
        ];

        expect(headersWithAuth(written, auth({}))).toEqual(written);
    });

    it('joins the cookie rows in one header, without the empty ones', () => {
        const written: [string, string][] = [
            ['Cookie', 'a=1'],
            ['Accept', '*/*'],
            ['COOKIE', ''],
            ['cookie', 'b=2'],
        ];

        expect(headersWithAuth(written, auth({}))).toEqual([
            ['Accept', '*/*'],
            ['Cookie', 'a=1; b=2'],
        ]);
    });

    it('rides the cookie of an API key after the ones written', () => {
        const parts = auth({ cookies: [['key', 's']] });

        expect(headersWithAuth([['cookie', 'a=1']], parts)).toEqual([['Cookie', 'a=1; key=s']]);
        expect(headersWithAuth([], parts)).toEqual([['Cookie', 'key=s']]);
    });
});
