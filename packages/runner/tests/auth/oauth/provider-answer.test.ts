import { afterEach, describe, expect, it } from 'vitest';

import { requestClientCredentials } from '../../../src/auth/oauth/client-credentials.js';
import { redirectAnswerOf, tokenAnswerOf } from '../../../src/auth/oauth/provider-answer.js';
import { requestRefresh } from '../../../src/auth/oauth/refresh-grant.js';
import { startTokenServer, type FakeTokenServer } from '../../../src/testing/token-server.js';

let server: FakeTokenServer | undefined;

afterEach(async () => {
    await server?.close();
    server = undefined;
});

async function answering(body: Record<string, unknown>) {
    server = await startTokenServer(() => ({ body }));

    return {
        type: 'oauth2-client-credentials' as const,
        tokenUrl: `${server.origin}/token`,
        clientId: 'client',
        clientSecret: 's3cret',
        clientAuth: 'basic' as const,
    };
}

/** An identity token of an issuer the app never heard of, unsigned as far as it matters. */
function identityOf(issuer: string): string {
    const now = Math.floor(Date.now() / 1000);
    const claims = { iss: issuer, aud: 'client', sub: 'someone', iat: now, exp: now + 600 };
    const encoded = [{ alg: 'RS256' }, claims].map((part) =>
        Buffer.from(JSON.stringify(part)).toString('base64url'),
    );

    return [...encoded, Buffer.from('signature').toString('base64url')].join('.');
}

const ISSUERS = [
    ['a trailing slash, as Auth0 writes it', 'https://tenant.auth0.com/'],
    ['a path, as Keycloak writes it', 'https://sso.example.com/realms/team'],
    ['another host, as Google does', 'https://accounts.google.com'],
] as const;

describe('a provider whose issuer is not the origin of its token url', () => {
    it.each(ISSUERS)('grants a token when its identity names %s', async (_form, issuer) => {
        const auth = await answering({
            access_token: 'granted',
            token_type: 'Bearer',
            id_token: identityOf(issuer),
        });

        await expect(requestClientCredentials(auth)).resolves.toMatchObject({
            accessToken: 'granted',
        });
        await expect(requestRefresh(auth, 'the-refresh')).resolves.toMatchObject({
            accessToken: 'granted',
        });
    });
});

describe('tokenAnswerOf', () => {
    it('reads the token of an answer that names no content type', async () => {
        const body = new TextEncoder().encode('{"access_token":"granted"}');

        const answer = await tokenAnswerOf(new Response(body));

        await expect(answer.json()).resolves.toEqual({
            access_token: 'granted',
            token_type: 'bearer',
        });
    });

    it('leaves a refusal as it came, body unread', async () => {
        const refusal = new Response('{"error":"invalid_grant"}', { status: 400 });

        await expect(tokenAnswerOf(refusal)).resolves.toBe(refusal);
        expect(refusal.bodyUsed).toBe(false);
    });

    it('leaves an answer that is not JSON for the library to refuse', async () => {
        const page = new Response('<html></html>');

        await expect(tokenAnswerOf(page)).resolves.toBe(page);
        expect(page.bodyUsed).toBe(false);
    });
});

describe('redirectAnswerOf', () => {
    it('drops the issuer and keeps the state and the code', () => {
        const came = new URLSearchParams({ code: 'c', state: 's', iss: 'https://elsewhere' });

        expect(redirectAnswerOf(came).toString()).toBe('code=c&state=s');
        expect(came.has('iss')).toBe(true);
    });
});
