import { describe, expect, it } from 'vitest';

import { serverWordsOf } from '../../../src/auth/oauth/server-words.js';
import { withoutCredentials } from '../../../src/auth/oauth/without-credentials.js';

function answer(body: string, status = 400, headers: Record<string, string> = {}): Response {
    return new Response(body, { status, headers });
}

describe('what a failed answer says outside the standard', () => {
    it.each([
        ['a message', '{"message":"falta grant"}', 'falta grant'],
        ['a nested message', '{"error":{"code":7,"message":"clave mala"}}', 'clave mala'],
        ['plain text', 'no such\n   realm', 'no such realm'],
        ['another object', '{"detail":"nope"}', '{"detail":"nope"}'],
    ])('reads %s', async (_what, body, said) => {
        await expect(serverWordsOf(answer(body))).resolves.toBe(said);
    });

    it.each([
        ['an empty answer', answer('')],
        ['a page', answer('<!doctype html><html></html>')],
        ['a page that says it is one', answer('boom', 500, { 'content-type': 'text/html' })],
    ])('has nothing to say of %s', async (_what, response) => {
        await expect(serverWordsOf(response)).resolves.toBeUndefined();
    });

    it.each([
        ['https://u:p@other.example/token?code=1#x', 'https://other.example/token'],
        ['/oauth/token?tenant=1', '/oauth/token'],
    ])('says where it redirects, without the query: %s', async (location, shown) => {
        await expect(serverWordsOf(answer('', 307, { location }))).resolves.toBe(
            `the endpoint redirects to ${shown}, which is not followed`,
        );
    });

    it('takes the user and the password out of an address it repeats', () => {
        expect(withoutCredentials('http://u:p@ss@host/a@b')).toBe('http://host/a@b');
        expect(withoutCredentials('{{url}}/token')).toBe('{{url}}/token');
        expect(withoutCredentials('http://u:pa/ss@host/t')).toBe('http://host/t');
        expect(withoutCredentials('http://host:80/users/@me')).toBe('http://host:80/users/@me');
    });
});
